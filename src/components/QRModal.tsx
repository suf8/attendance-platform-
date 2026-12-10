import React, { useEffect, useState } from 'react';
import { Download, FileText, X } from 'lucide-react';
import type { AppData } from '../types/attendance';
import { generateQRDataURL } from '../utils/qrHelper';

interface QRModalProps {
  studentId: string | null;
  appData: AppData;
  onClose: () => void;
  onOpenPDF: (studentId: string) => void;
}

export const QRModal: React.FC<QRModalProps> = ({
  studentId,
  appData,
  onClose,
  onOpenPDF,
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const student = studentId ? appData.students.find((s) => s.id === studentId) : null;
  const group = student ? appData.groups.find((g) => g.id === student.groupId) : null;

  useEffect(() => {
    let cancelled = false;
    if (student) {
      generateQRDataURL(student.code, 190).then((url) => {
        if (!cancelled) setQrUrl(url);
      });
    } else {
      setQrUrl('');
    }
    return () => {
      cancelled = true;
    };
  }, [student]);

  if (!student) return null;

  const deptLabel = student.department || appData.settings.departmentName;

  const handleDownloadPNG = () => {
    if (!qrUrl) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 420;
      c.height = 510;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = '#1e40af';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

      ctx.fillStyle = '#475569';
      ctx.font = 'bold 17px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(`${appData.settings.collegeName} - ${deptLabel}`, 210, 52);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 23px Arial';
      ctx.fillText(student.name, 210, 92);

      ctx.fillStyle = '#1e40af';
      ctx.font = 'bold 18px Arial';
      ctx.fillText(
        (group ? group.name : '') + (student.uniId ? ` | ${student.uniId}` : ''),
        210,
        125,
      );

      ctx.drawImage(img, 110, 155, 200, 200);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 28px monospace';
      ctx.fillText(student.code, 210, 405);

      const link = document.createElement('a');
      link.download = `QR_${student.code}_${student.name.replace(/\s+/g, '_')}.png`;
      link.href = c.toDataURL('image/png');
      link.click();
    };
    img.src = qrUrl;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 dark:bg-slate-950/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h3 id="qr-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
            بطاقة QR للطالب
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة بطاقة QR"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>إغلاق</span>
          </button>
        </div>

        <div className="mx-auto my-3 max-w-[300px] rounded-xl border-2 border-blue-800 bg-white p-4 text-center">
          <div className="text-xs text-slate-500">
            {appData.settings.collegeName} - {deptLabel}
          </div>
          <div className="mt-1 text-lg font-bold text-slate-900">{student.name}</div>
          <div className="text-sm font-bold text-blue-800">
            {group ? group.name : ''}
            {student.uniId ? ` | ${student.uniId}` : ''}
          </div>
          <div className="my-3 flex justify-center">
            {qrUrl ? (
              <img
                src={qrUrl}
                alt={`رمز QR للطالب ${student.name}`}
                className="h-44 w-44 rounded border border-slate-100"
              />
            ) : (
              <div className="flex h-44 w-44 items-center justify-center bg-slate-50 text-xs text-slate-400">
                جاري توليد الرمز...
              </div>
            )}
          </div>
          <div className="font-code text-xl font-bold tracking-widest text-slate-900">
            {student.code}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPNG}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>تحميل كصورة PNG</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenPDF(student.id);
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>تنزيل ملف الطالب (PDF)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
