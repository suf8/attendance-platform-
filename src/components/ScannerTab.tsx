import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  ImageUp,
  CheckCircle2,
  AlertTriangle,
  Search,
  Bluetooth,
  BluetoothConnected,
  WifiOff,
  RefreshCw,
} from 'lucide-react';
import type { AppData, OfflineScanRecord, Student } from '../types/attendance';
import {
  findStudentByScanCode,
  formatLocalDate,
  getStudentStats,
  getYearContext,
  parseLocalDate,
} from '../utils/dateAndStats';
import { playBeep } from '../utils/qrHelper';

interface ScannerTabProps {
  appData: AppData;
  isOnline: boolean;
  onMarkAttendance: (
    studentId: string,
    date: string,
    source: OfflineScanRecord['source'],
  ) => {
    status: 'marked' | 'already';
    student: Student;
  };
  onSyncOfflineQueue: () => Promise<void>;
}

const BLE_SERVICES = [
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART
  '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10 / Serial BLE
  '00001812-0000-1000-8000-00805f9b34fb', // HID over GATT
];

export const ScannerTab: React.FC<ScannerTabProps> = ({
  appData,
  isOnline,
  onMarkAttendance,
  onSyncOfflineQueue,
}) => {
  const [scanDate, setScanDate] = useState<string>(() => formatLocalDate(new Date()));
  const [groupFilter, setGroupFilter] = useState<string>('');
  const [manualQuery, setManualQuery] = useState<string>('');
  const [bluetoothInput, setBluetoothInput] = useState<string>('');
  const [bluetoothHidActive, setBluetoothHidActive] = useState<boolean>(true);
  const [bleDeviceName, setBleDeviceName] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'info' | 'err';
    message: string;
  } | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ text: string; time: number }>({ text: '', time: 0 });
  const scanDateRef = useRef(scanDate);
  const groupFilterRef = useRef(groupFilter);
  const studentsRef = useRef(appData.students);
  const groupsRef = useRef(appData.groups);
  const hidBufferRef = useRef<{ text: string; lastTime: number }>({ text: '', lastTime: 0 });
  const bleDeviceRef = useRef<{ gatt?: { connected: boolean; disconnect: () => void } } | null>(
    null,
  );

  useEffect(() => {
    scanDateRef.current = scanDate;
  }, [scanDate]);

  useEffect(() => {
    groupFilterRef.current = groupFilter;
  }, [groupFilter]);

  useEffect(() => {
    studentsRef.current = appData.students;
    groupsRef.current = appData.groups;
  }, [appData.students, appData.groups]);

  useEffect(() => {
    return () => {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
      if (bleDeviceRef.current?.gatt?.connected) {
        bleDeviceRef.current.gatt.disconnect();
      }
    };
  }, []);

  const handleCodeDetected = (
    rawText: string,
    source: OfflineScanRecord['source'] = 'camera',
  ) => {
    const now = Date.now();
    if (rawText === lastScanRef.current.text && now - lastScanRef.current.time < 2200) {
      return;
    }
    lastScanRef.current = { text: rawText, time: now };

    const student = findStudentByScanCode(studentsRef.current, rawText);
    if (!student) {
      playBeep(false);
      setFeedback({
        type: 'err',
        message: `الكود "${rawText.trim()}" غير مسجل في هذا القسم.`,
      });
      return;
    }

    const activeFilter = groupFilterRef.current;
    if (activeFilter && student.groupId !== activeFilter) {
      playBeep(false);
      const sGrp = groupsRef.current.find((g) => g.id === student.groupId);
      setFeedback({
        type: 'err',
        message: `الطالب "${student.name}" (${student.code}) ينتمي إلى (${sGrp ? sGrp.name : 'كروب آخر'}) وليس الكروب المحدد.`,
      });
      return;
    }

    const dateToMark = scanDateRef.current || formatLocalDate(new Date());
    const result = onMarkAttendance(student.id, dateToMark, source);
    const grp = groupsRef.current.find((g) => g.id === student.groupId);
    const ctx = getYearContext(appData, null);
    playBeep(true);

    const offlineNote = !navigator.onLine ? ' (حفظ أوفلاين)' : '';
    if (result.status === 'already') {
      setFeedback({
        type: 'info',
        message: `الطالب "${student.name}" [${student.code}] (${grp ? grp.name : ''}) مسجل حضور مسبقاً لتاريخ ${dateToMark}.`,
      });
    } else {
      const stats = ctx ? getStudentStats(result.student, ctx) : { present: 0, absent: 0 };
      setFeedback({
        type: 'ok',
        message: `تم تسجيل حضور: ${student.name} [${student.code}] (${grp ? grp.name : ''}) — الحضور: ${stats.present} · الغياب: ${stats.absent}${offlineNote}`,
      });
    }
  };

  // Global Bluetooth HID Keyboard-Wedge Scanner Listener (works offline)
  useEffect(() => {
    if (!bluetoothHidActive) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      const now = Date.now();
      if (now - hidBufferRef.current.lastTime > 150) {
        hidBufferRef.current.text = '';
      }
      hidBufferRef.current.lastTime = now;

      if (e.key === 'Enter') {
        const scanned = hidBufferRef.current.text.trim();
        hidBufferRef.current.text = '';
        if (scanned.length >= 2) {
          handleCodeDetected(scanned, 'bluetooth-hid');
        }
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        hidBufferRef.current.text += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bluetoothHidActive]);

  const handleBluetoothInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = bluetoothInput.trim();
    if (!val) return;
    handleCodeDetected(val, 'bluetooth-hid');
    setBluetoothInput('');
  };

  const connectWebBluetoothBLE = async () => {
    const nav = navigator as unknown as {
      bluetooth?: {
        requestDevice: (opts: {
          acceptAllDevices?: boolean;
          optionalServices?: string[];
        }) => Promise<{
          name?: string;
          gatt?: {
            connected: boolean;
            connect: () => Promise<{
              getPrimaryServices: () => Promise<
                Array<{
                  getCharacteristics: () => Promise<
                    Array<{
                      properties: { notify: boolean };
                      startNotifications: () => Promise<void>;
                      addEventListener: (
                        ev: string,
                        cb: (e: Event) => void,
                      ) => void;
                    }>
                  >;
                }>
              >;
            }>;
            disconnect: () => void;
          };
        }>;
      };
    };

    if (!nav.bluetooth) {
      setFeedback({
        type: 'info',
        message:
          'متصفحك لا يدعم Web Bluetooth BLE المباشر. يمكنك استخدام وضع البلوتوث HID القياسي أعلاه: قم بإقران ماسح البلوتوث بالهاتف أو الحاسوب وامسح الكود مباشرة (يعمل بدون إنترنت).',
      });
      return;
    }

    try {
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: BLE_SERVICES,
      });
      bleDeviceRef.current = device;
      const server = await device.gatt?.connect();
      if (!server) throw new Error('GATT unavailable');

      const services = await server.getPrimaryServices();
      let subscribed = false;
      for (const service of services) {
        const chars = await service.getCharacteristics();
        for (const ch of chars) {
          if (ch.properties.notify) {
            await ch.startNotifications();
            ch.addEventListener('characteristicvaluechanged', (ev: Event) => {
              const target = ev.target as { value?: DataView } | null;
              if (!target?.value) return;
              const decoded = new TextDecoder().decode(target.value).trim();
              if (decoded) {
                handleCodeDetected(decoded, 'bluetooth-ble');
              }
            });
            subscribed = true;
          }
        }
      }

      setBleDeviceName(device.name || 'ماسح بلوتوث BLE');
      setFeedback({
        type: 'ok',
        message: subscribed
          ? `تم الاتصال بجهاز البلوتوث "${device.name || 'BLE'}" بنجاح (يعمل بدون إنترنت).`
          : `تم الاقتران بجهاز "${device.name || 'BLE'}"، استخدم حقل البلوتوث لإدخال القراءات.`,
      });
    } catch {
      setFeedback({
        type: 'err',
        message: 'لم يكتمل الاتصال بجهاز البلوتوث BLE أو تم إلغاؤه.',
      });
    }
  };

  const disconnectBLE = () => {
    if (bleDeviceRef.current?.gatt?.connected) {
      bleDeviceRef.current.gatt.disconnect();
    }
    setBleDeviceName(null);
  };

  const startCamera = async () => {
    if (isScanning) return;
    try {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('qr-reader');
      }
      await scannerRef.current.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => handleCodeDetected(decodedText, 'camera'),
        () => {},
      );
      setIsScanning(true);
      setFeedback(null);
    } catch {
      setFeedback({
        type: 'err',
        message:
          'تعذر فتح الكاميرا المباشرة. تأكد من منح إذن الكاميرا أو استخدم المسح من صورة أو البلوتوث.',
      });
    }
  };

  const stopCamera = async () => {
    if (!scannerRef.current || !isScanning) return;
    try {
      await scannerRef.current.stop();
    } catch {
      // ignore stop error
    }
    setIsScanning(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fileScanner = new Html5Qrcode('qr-file-reader');
      const result = await fileScanner.scanFile(file, false);
      handleCodeDetected(result, 'camera');
    } catch {
      playBeep(false);
      setFeedback({ type: 'err', message: 'لم يتم العثور على رمز QR واضح داخل الصورة.' });
    }
    e.target.value = '';
  };

  const dateObj = parseLocalDate(scanDate);
  const warnings: string[] = [];
  if (scanDate < appData.settings.startDate || scanDate > appData.settings.endDate) {
    warnings.push('هذا التاريخ خارج نطاق العام الدراسي المحدد.');
  }
  if (dateObj && !appData.settings.workDays.includes(dateObj.getDay())) {
    warnings.push('هذا اليوم ليس ضمن أيام الدوام الأسبوعية المحددة.');
  }

  const manualMatches = manualQuery.trim()
    ? appData.students
        .filter((s) => {
          const q = manualQuery.trim().toLowerCase();
          return (
            s.name.toLowerCase().includes(q) ||
            (s.code || '').toLowerCase().includes(q) ||
            `st:${s.code}`.toLowerCase().includes(q) ||
            (s.uniId || '').toLowerCase().includes(q)
          );
        })
        .slice(0, 8)
    : [];

  const yearCtx = getYearContext(appData, null);
  const activeDoctor = (appData.doctors || []).find((d) => d.id === appData.activeDoctorId);
  const presentToday = appData.students.filter((s) => {
    if (appData.activeDoctorId && s.doctorAttendance) {
      return (s.doctorAttendance[appData.activeDoctorId] || []).includes(scanDate);
    }
    return (s.attendanceDates || []).includes(scanDate);
  });

  const pendingOfflineCount = (appData.offlineQueue || []).length;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Scanner Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            مسح رمز QR للطالب
          </h2>
          {activeDoctor && (
            <span className="text-xs font-semibold text-blue-800 dark:text-blue-400">
              {activeDoctor.name} · {activeDoctor.subject}
            </span>
          )}
        </div>

        {(!isOnline || pendingOfflineCount > 0) && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {!isOnline
                  ? 'وضع عدم الاتصال (أوفلاين): يتم حفظ المسح محلياً وسيتم رفعه تلقائياً عند توفر الإنترنت.'
                  : `يوجد ${pendingOfflineCount} تسجيل حضور بانتظار المزامنة السحابية.`}
              </span>
            </div>
            {isOnline && pendingOfflineCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onSyncOfflineQueue().catch(() => {});
                }}
                className="inline-flex items-center gap-1 rounded bg-amber-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-800"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>مزامنة الآن</span>
              </button>
            )}
          </div>
        )}

        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="scan-date"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              تاريخ المحاضرة / الدوام
            </label>
            <input
              id="scan-date"
              type="date"
              value={scanDate}
              onChange={(e) => setScanDate(e.target.value)}
              className="font-mono-num w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="scan-group-filter"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              تصفية حسب الكروب (اختياري)
            </label>
            <select
              id="scan-group-filter"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">كل الكروبات (كشف تلقائي)</option>
              {appData.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400"
              aria-hidden="true"
            />
            <span>تنبيه: {warnings.join(' ')}</span>
          </div>
        )}

        <div className="mb-4 flex flex-wrap gap-2">
          {!isScanning ? (
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>تشغيل الكاميرا للمسح</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-800"
            >
              <CameraOff className="h-4 w-4" aria-hidden="true" />
              <span>إيقاف الكاميرا</span>
            </button>
          )}

          <label className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            <ImageUp className="h-4 w-4" aria-hidden="true" />
            <span>مسح من صورة</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileUpload}
              className="sr-only"
            />
          </label>
        </div>

        <div className="mx-auto w-full max-w-md overflow-hidden rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50">
          <div id="qr-reader" className="w-full" />
          {!isScanning && (
            <div className="px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
              اضغط على «تشغيل الكاميرا للمسح» لمسح بطاقة الطالب مباشرة، أو اختر «مسح من صورة».
            </div>
          )}
        </div>
        <div id="qr-file-reader" className="hidden" />

        {/* Offline Bluetooth QR Scanner Section */}
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <Bluetooth className="h-4 w-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
              <span>ماسح البلوتوث (أوفلاين بدون إنترنت)</span>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={bluetoothHidActive}
                onChange={(e) => setBluetoothHidActive(e.target.checked)}
                className="h-3.5 w-3.5 accent-blue-700"
              />
              <span>استقبال تلقائي (HID)</span>
            </label>
          </div>
          <p className="mb-3 text-xs text-slate-600 dark:text-slate-400">
            يدعم أجهزة مسح الباركود/QR عبر البلوتوث (HID أو BLE) لتسجيل الحضور مباشرة بالكود
            الثلاثي (مثل A01) حتى عند انقطاع الإنترنت.
          </p>

          <form onSubmit={handleBluetoothInputSubmit} className="mb-2.5 flex flex-wrap gap-2">
            <label htmlFor="bluetooth-scan-input" className="sr-only">
              إدخال قراءة البلوتوث أو الكود الثلاثي
            </label>
            <input
              id="bluetooth-scan-input"
              type="text"
              value={bluetoothInput}
              onChange={(e) => setBluetoothInput(e.target.value)}
              placeholder="امسح بالبلوتوث أو اكتب الكود الثلاثي (مثال: A01)"
              className="font-mono-num min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="whitespace-nowrap rounded-lg bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-900 dark:bg-blue-700 dark:hover:bg-blue-600"
            >
              تسجيل القراءة
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            {!bleDeviceName ? (
              <button
                type="button"
                onClick={connectWebBluetoothBLE}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Bluetooth className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                <span>ربط جهاز بلوتوث مباشر (BLE)</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <BluetoothConnected className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>متصل: {bleDeviceName}</span>
                </span>
                <button
                  type="button"
                  onClick={disconnectBLE}
                  className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                >
                  فصل
                </button>
              </div>
            )}
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-4 rounded-lg border px-4 py-3 text-sm font-semibold ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                : feedback.type === 'info'
                  ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300'
                  : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300'
            }`}
          >
            {feedback.message}
          </div>
        )}

        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-slate-800">
          <label
            htmlFor="manual-search"
            className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            تسجيل حضور يدوي سريع (بحث بالاسم أو الكود الثلاثي مثل A01)
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="manual-search"
              type="text"
              value={manualQuery}
              onChange={(e) => setManualQuery(e.target.value)}
              placeholder="اكتب اسم الطالب أو الكود (مثل A01)..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm text-slate-900 focus:border-blue-700 focus:outline-2 focus:outline-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {manualQuery.trim() && (
            <div className="mt-2 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {manualMatches.length > 0 ? (
                manualMatches.map((stu) => {
                  const grp = appData.groups.find((g) => g.id === stu.groupId);
                  return (
                    <div
                      key={stu.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-code ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                          {stu.code}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {stu.name}
                        </span>
                        <span className="mr-2 text-xs text-slate-500 dark:text-slate-400">
                          {grp ? grp.name : '—'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCodeDetected(stu.code, 'manual')}
                        className="shrink-0 whitespace-nowrap rounded-md bg-emerald-700 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
                      >
                        تسجيل حضور
                      </button>
                    </div>
                  );
                })
              ) : (
                <p className="p-3 text-center text-xs text-slate-500 dark:text-slate-400">
                  لا توجد نتائج مطابقة.
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Today's Scans Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            سجل الحاضرين لهذا التاريخ
          </h2>
          <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400">
            {presentToday.length} طالب
          </span>
        </div>

        <div className="max-h-[520px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
          {presentToday.length > 0 ? (
            presentToday.map((stu, idx) => {
              const grp = appData.groups.find((g) => g.id === stu.groupId);
              const stats = yearCtx
                ? getStudentStats(stu, yearCtx)
                : { present: stu.attendanceDates.length, absent: 0 };
              return (
                <div
                  key={stu.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      <span className="font-mono-num ml-1.5 text-slate-400">{idx + 1}.</span>
                      <span className="font-code ml-2 text-xs font-bold text-blue-700 dark:text-blue-400">
                        [{stu.code}]
                      </span>
                      {stu.name}
                    </div>
                    <div className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                      {grp ? grp.name : '—'} · حضور: {stats.present} · غياب: {stats.absent}
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    حاضر
                  </span>
                </div>
              );
            })
          ) : (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              لم يتم تسجيل حضور أي طالب في تاريخ <span className="font-code">{scanDate}</span>{' '}
              بعد.
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
