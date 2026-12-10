import React, { useEffect, useState } from 'react';
import { Plus, ShieldCheck, UserPlus } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AdminUserRecord, AllowedDoctorRecord } from '../types/attendance';
import {
  addAllowedDoctorEmail,
  formatCloudAuthError,
  registerAdminUser,
  removeAdminUser,
  removeAllowedDoctorEmail,
  subscribeAdmins,
  subscribeAllowedDoctors,
} from '../utils/cloudSync';

interface AdminAccessPanelProps {
  cloudUser: User | null;
  isAdmin: boolean;
}

export const AdminAccessPanel: React.FC<AdminAccessPanelProps> = ({ cloudUser, isAdmin }) => {
  const [allowedDoctors, setAllowedDoctors] = useState<AllowedDoctorRecord[]>([]);
  const [allowedEmail, setAllowedEmail] = useState('');
  const [allowedDoctorName, setAllowedDoctorName] = useState('');
  const [allowedBusy, setAllowedBusy] = useState(false);
  const [allowedMsg, setAllowedMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [admins, setAdmins] = useState<AdminUserRecord[]>([]);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [adminMsg, setAdminMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canSubscribe = Boolean(cloudUser && cloudUser.emailVerified && isAdmin);

  useEffect(() => {
    if (!canSubscribe) return;

    const unsubAllowed = subscribeAllowedDoctors(
      (items) => {
        setAllowedDoctors(items);
      },
      (err) => {
        setAllowedMsg({
          type: 'err',
          text: `تعذر مزامنة قائمة الدكاترة المصرح بهم: ${formatCloudAuthError(err)}`,
        });
      },
    );

    const unsubAdmins = subscribeAdmins(
      (items) => {
        setAdmins(items);
      },
      (err) => {
        setAdminMsg({
          type: 'err',
          text: `تعذر مزامنة قائمة الأدمنية: ${formatCloudAuthError(err)}`,
        });
      },
    );

    return () => {
      unsubAllowed();
      unsubAdmins();
    };
  }, [canSubscribe]);

  if (!canSubscribe || !cloudUser) {
    return null;
  }

  const handleAddAllowedDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = allowedEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      setAllowedMsg({ type: 'err', text: 'يرجى إدخال بريد إلكتروني صحيح للدكتور.' });
      return;
    }
    setAllowedBusy(true);
    setAllowedMsg(null);
    try {
      await addAllowedDoctorEmail(clean, allowedDoctorName);
      setAllowedEmail('');
      setAllowedDoctorName('');
      setAllowedMsg({
        type: 'ok',
        text: `تم منح صلاحية الدخول للبريد (${clean}). يمكنه الآن إنشاء حساب أو تسجيل الدخول ببياناته المستقلة.`,
      });
    } catch (err) {
      setAllowedMsg({
        type: 'err',
        text: `تعذر إضافة البريد: ${formatCloudAuthError(err)}`,
      });
    } finally {
      setAllowedBusy(false);
    }
  };

  const handleRemoveAllowedDoctor = async (emailHash: string, email: string) => {
    setAllowedBusy(true);
    setAllowedMsg(null);
    try {
      await removeAllowedDoctorEmail(emailHash);
      setAllowedMsg({
        type: 'ok',
        text: `تم سحب صلاحية الدخول من (${email}).`,
      });
    } catch (err) {
      setAllowedMsg({
        type: 'err',
        text: `تعذر سحب الصلاحية: ${formatCloudAuthError(err)}`,
      });
    } finally {
      setAllowedBusy(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminUid.trim() || !newAdminEmail.trim()) {
      setAdminMsg({ type: 'err', text: 'يرجى إدخال UID والبريد الإلكتروني.' });
      return;
    }
    try {
      await registerAdminUser(newAdminUid.trim(), newAdminEmail.trim(), newAdminName.trim());
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      setAdminMsg({ type: 'ok', text: 'تمت إضافة الأدمن بنجاح.' });
    } catch (err) {
      setAdminMsg({
        type: 'err',
        text: `تعذر إضافة الأدمن: ${formatCloudAuthError(err)}`,
      });
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    try {
      await removeAdminUser(uid);
      setAdminMsg({ type: 'ok', text: 'تمت إزالة الأدمن بنجاح.' });
    } catch (err) {
      setAdminMsg({
        type: 'err',
        text: `تعذر إزالة الأدمن: ${formatCloudAuthError(err)}`,
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Manual Allowed Doctor Emails (قسم حساب جديد) */}
      <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900/60 dark:bg-blue-950/20">
        <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-blue-900 dark:text-blue-300">
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>إدارة صلاحية دخول الدكاترة (إضافة بريد دكتور — قسم حساب جديد)</span>
        </h3>
        <p className="mb-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          حدّد هنا إيميلات الدكاترة والأساتذة المصرّح لهم بتسجيل الدخول أو إنشاء حساب في الموقع.
          كل حساب دكتور يمتلك بياناته الخاصة في السحابة (كروباته، طلابه، وسجلات حضوره) بشكل مستقل
          تماماً ولا يشترك مع أي حساب آخر.
        </p>

        {allowedMsg && (
          <div
            role={allowedMsg.type === 'err' ? 'alert' : 'status'}
            className={`mb-3 rounded-lg border px-3 py-2 text-xs font-semibold ${
              allowedMsg.type === 'err'
                ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
            }`}
          >
            {allowedMsg.text}
          </div>
        )}

        <form
          onSubmit={handleAddAllowedDoctor}
          className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-3"
        >
          <input
            type="email"
            dir="ltr"
            required
            value={allowedEmail}
            onChange={(e) => setAllowedEmail(e.target.value)}
            placeholder="doctor.email@gmail.com"
            aria-label="البريد الإلكتروني للدكتور المصرّح له"
            className="font-mono-num rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={allowedDoctorName}
            onChange={(e) => setAllowedDoctorName(e.target.value)}
            placeholder="اسم الدكتور أو المادة (اختياري)"
            aria-label="اسم الدكتور (اختياري)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={allowedBusy}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-900 disabled:opacity-60 dark:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{allowedBusy ? 'جاري الإضافة...' : 'إضافة ومنح صلاحية الدخول'}</span>
          </button>
        </form>

        {allowedDoctors.length > 0 ? (
          <div className="divide-y divide-blue-200/70 rounded-lg border border-blue-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {allowedDoctors.map((docItem) => (
              <div
                key={docItem.emailHash}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-code font-semibold text-slate-800 dark:text-slate-100">
                    {docItem.email}
                  </span>
                  {docItem.doctorName && (
                    <span className="mr-2 text-slate-500 dark:text-slate-400">
                      · {docItem.doctorName}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={allowedBusy}
                  onClick={() => handleRemoveAllowedDoctor(docItem.emailHash, docItem.email)}
                  className="rounded px-2 py-1 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950/40"
                >
                  سحب الصلاحية
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-600 dark:text-slate-400">
            لم تُضف إيميلات دكاترة بعد. أضف إيميل الدكتور أعلاه حتى يتمكن من إنشاء حسابه والدخول
            ببياناته المستقلة.
          </p>
        )}
      </div>

      {/* Admin Delegation Section */}
      <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-4 dark:border-violet-900/50 dark:bg-violet-950/20">
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-violet-900 dark:text-violet-300">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>لوحة تحكم الأدمن (Admin)</span>
        </h3>
        <p className="mb-3 text-xs text-slate-600 dark:text-slate-400">
          بصفتك أدمن في النظام يمكنك إدارة حسابات الأدمن المساعدين المسجلين في قاعدة البيانات.
          <span className="font-code mt-1 block">معرفك (UID): {cloudUser.uid}</span>
        </p>
        {adminMsg && (
          <p
            role={adminMsg.type === 'err' ? 'alert' : 'status'}
            className={`mb-2 text-xs font-semibold ${
              adminMsg.type === 'err'
                ? 'text-red-700 dark:text-red-300'
                : 'text-violet-800 dark:text-violet-300'
            }`}
          >
            {adminMsg.text}
          </p>
        )}
        <form onSubmit={handleAddAdmin} className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            type="text"
            dir="ltr"
            value={newAdminUid}
            onChange={(e) => setNewAdminUid(e.target.value)}
            placeholder="Firebase UID"
            className="font-mono-num rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <input
            type="email"
            dir="ltr"
            value={newAdminEmail}
            onChange={(e) => setNewAdminEmail(e.target.value)}
            placeholder="assistant-admin@gmail.com"
            className="font-mono-num rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={newAdminName}
            onChange={(e) => setNewAdminName(e.target.value)}
            placeholder="الاسم (اختياري)"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            className="whitespace-nowrap rounded-lg bg-violet-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-800"
          >
            إضافة أدمن
          </button>
        </form>

        {admins.length > 0 && (
          <div className="divide-y divide-violet-200/70 rounded-lg border border-violet-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            {admins.map((adm) => (
              <div
                key={adm.uid}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <span className="font-code text-slate-700 dark:text-slate-200">
                  {adm.email} ({adm.uid})
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveAdmin(adm.uid)}
                  className="rounded px-2 py-1 text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                >
                  إزالة
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
