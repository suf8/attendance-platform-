import React, { useEffect, useMemo, useRef, useState } from 'react';
import html2pdf from 'html2pdf.js';
import { Download, Printer, X } from 'lucide-react';
import type { AppData } from '../types/attendance';
import {
  DAY_NAMES_AR,
  buildStudentTimeline,
  formatLocalDate,
  getYearContext,
} from '../utils/dateAndStats';
import { createECGImageDataUrl } from '../utils/ecgRenderer';
import { generateQRDataURL } from '../utils/qrHelper';

interface PDFModalProps {
  studentId: string | null;
  archiveId: string | null;
  appData: AppData;
  onClose: () => void;
  onPrintHTML: (htmlContent: string) => void;
}

export const PDFModal: React.FC<PDFModalProps> = ({
  studentId,
  archiveId,
  appData,
  onClose,
  onPrintHTML,
}) => {
  const [qrImg, setQrImg] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string>('جاري تجهيز ملف PDF...');
  const [reportScope, setReportScope] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('');
  const targetRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const yearCtx = useMemo(() => getYearContext(appData, archiveId), [appData, archiveId]);
  const student = useMemo(
    () => (studentId && yearCtx ? yearCtx.students.find((s) => s.id === studentId) || null : null),
    [studentId, yearCtx],
  );
  const timeline = useMemo(
    () => (student && yearCtx ? buildStudentTimeline(student, yearCtx) : null),
    [student, yearCtx],
  );

  useEffect(() => {
    if (timeline && timeline.months.length > 0) {
      const currentMonthKey = formatLocalDate(new Date()).slice(0, 7);
      const match =
        timeline.months.find((m) => m.monthKey === currentMonthKey) ||
        timeline.months.find((m) => m.scheduled > 0) ||
        timeline.months[0];
      setSelectedMonthKey(match.monthKey);
    }
  }, [timeline]);

  const activeMonth = useMemo(() => {
    if (!timeline || !timeline.months.length) return null;
    return (
      timeline.months.find((m) => m.monthKey === selectedMonthKey) || timeline.months[0]
    );
  }, [timeline, selectedMonthKey]);

  const ecgList = useMemo(() => {
    if (!timeline) return [];
    const monthsToDraw =
      reportScope === 'monthly' && activeMonth ? [activeMonth] : timeline.months;
    return monthsToDraw.map((m) => ({
      month: m,
      imgUrl: createECGImageDataUrl(m, { cleanPrint: true }),
    }));
  }, [timeline, reportScope, activeMonth]);

  const fileName =
    student && yearCtx
      ? reportScope === 'monthly' && activeMonth
        ? `تقرير_شهري_${student.code}_${student.name.replace(/\s+/g, '_')}_${activeMonth.monthKey}.pdf`
        : `ملف_${student.code}_${student.name.replace(/\s+/g, '_')}_${yearCtx.yearLabel}.pdf`
      : 'student_report.pdf';

  const triggerDownload = async () => {
    if (!targetRef.current) return;
    if (scrollRef.current) scrollRef.current.scrollTop = 0;

    setStatusMsg('جاري إنشاء ملف PDF الاحترافي...');
    try {
      const opt = {
        margin: [10, 10, 10, 10] as [number, number, number, number],
        filename: fileName,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          scrollY: 0,
          onclone: (clonedDoc: Document) => {
            clonedDoc
              .querySelectorAll('style, link[rel="stylesheet"]')
              .forEach((el) => el.remove());

            const style = clonedDoc.createElement('style');
            style.textContent = `
              * {
                box-sizing: border-box;
                font-family: Tahoma, 'Segoe UI', Arial, sans-serif;
                letter-spacing: 0px;
                word-spacing: 3px;
              }
              html, body {
                margin: 0;
                padding: 0;
                background: #ffffff;
                color: #0f172a;
                direction: rtl;
                line-height: 1.9;
              }
              #pdf-render-target {
                width: 730px;
                margin: 0 auto;
                background: #ffffff;
                color: #0f172a;
                padding: 24px;
                direction: rtl;
                text-align: right;
                unicode-bidi: embed;
              }
              .pdf-section {
                margin-bottom: 20px;
                page-break-inside: avoid;
              }
              .pdf-table {
                width: 100%;
                border-collapse: collapse;
                font-size: 12px;
                margin-top: 8px;
                color: #0f172a;
              }
              .pdf-table th, .pdf-table td {
                border: 1px solid #cbd5e1;
                padding: 8px 10px;
                text-align: right;
                line-height: 1.85;
              }
              .pdf-table th {
                background-color: #f8fafc;
                color: #1e293b;
                font-weight: 700;
              }
            `;
            clonedDoc.head.appendChild(style);
          },
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' as const },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
      };
      await html2pdf().set(opt).from(targetRef.current).save();
      setStatusMsg('تم تنزيل ملف PDF بنجاح.');
    } catch {
      setStatusMsg('حدث خطأ أثناء التصدير التلقائي، يمكنك استخدام زر "طباعة / حفظ كـ PDF".');
    } finally {
      document.querySelectorAll('.html2pdf__overlay').forEach((el) => el.remove());
    }
  };

  useEffect(() => {
    if (!student) return;
    let cancelled = false;
    setStatusMsg('جاهز للمعاينة والتنزيل بصيغة PDF.');
    generateQRDataURL(student.code, 100).then((url) => {
      if (!cancelled) setQrImg(url);
    });
    return () => {
      cancelled = true;
    };
  }, [student]);

  if (!student || !yearCtx || !timeline) return null;

  const st = yearCtx.settings;
  const grp = yearCtx.groups.find((g) => g.id === student.groupId);
  const activeDoctor = yearCtx.doctors.find((d) => d.id === yearCtx.activeDoctorId);
  const dayNamesStr = st.workDays.map((d) => DAY_NAMES_AR[d]).join(' ، ');
  const week1 = timeline.weeks[0];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/80 p-4 dark:bg-slate-950/90"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-modal-status"
    >
      <div className="w-full max-w-5xl rounded-xl border border-slate-300 bg-slate-200 p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white px-4 py-3 dark:bg-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <div id="pdf-modal-status" className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {statusMsg}
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="نوع التقرير"
                value={reportScope}
                onChange={(e) => setReportScope(e.target.value as 'monthly' | 'yearly')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="monthly">تقرير شهري احترافي (نظيف ومختصر)</option>
                <option value="yearly">التقرير السنوي الكامل</option>
              </select>

              {reportScope === 'monthly' && timeline.months.length > 0 && (
                <select
                  aria-label="اختيار الشهر للتقرير"
                  value={activeMonth?.monthKey || ''}
                  onChange={(e) => setSelectedMonthKey(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                >
                  {timeline.months.map((m) => (
                    <option key={m.monthKey} value={m.monthKey}>
                      {m.monthLabel}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={triggerDownload}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-red-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-800"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تنزيل ملف PDF</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (targetRef.current) onPrintHTML(targetRef.current.innerHTML);
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-900"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>طباعة / حفظ كـ PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق معاينة PDF"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>إغلاق</span>
            </button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="max-h-[75vh] overflow-auto rounded-lg bg-slate-300 p-3 dark:bg-slate-950"
        >
          <div id="pdf-render-target" ref={targetRef}>
            {/* Clean Formal Header */}
            <div
              className="pdf-section"
              style={{
                borderBottom: '2px solid #1e293b',
                paddingBottom: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <h2
                  style={{
                    margin: 0,
                    color: '#0f172a',
                    fontSize: '18px',
                    fontWeight: 700,
                    lineHeight: 1.6,
                  }}
                >
                  {reportScope === 'monthly' && activeMonth
                    ? `التقرير الشهري لحضور الطالب — ${activeMonth.monthLabel}`
                    : 'الملف السنوي الشامل لحضور وغياب الطالب'}
                </h2>
                <div style={{ fontSize: '13px', color: '#334155', marginTop: '4px' }}>
                  {st.collegeName} — قسم {student.department || st.departmentName}
                </div>
                {activeDoctor && (
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                    الأستاذ: {activeDoctor.name} — المادة: {activeDoctor.subject}
                  </div>
                )}
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                  العام الدراسي: {yearCtx.yearLabel} | تاريخ الإصدار: {formatLocalDate(new Date())}
                </div>
              </div>
              {qrImg && (
                <div style={{ textAlign: 'center' }}>
                  <img
                    src={qrImg}
                    alt={`QR ${student.code}`}
                    style={{
                      width: '82px',
                      height: '82px',
                      border: '1px solid #cbd5e1',
                      padding: '3px',
                      borderRadius: '4px',
                    }}
                  />
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                    {student.code}
                  </div>
                </div>
              )}
            </div>

            {/* 1. Student Details */}
            <div className="pdf-section">
              <strong style={{ color: '#0f172a', fontSize: '13px' }}>
                أولاً: بيانات الطالب والقسم الخاص:
              </strong>
              <table className="pdf-table">
                <tbody>
                  <tr>
                    <th>اسم الطالب</th>
                    <td>
                      <strong>{student.name}</strong>
                    </td>
                    <th>كود الطالب</th>
                    <td>
                      <strong>{student.code}</strong>
                    </td>
                  </tr>
                  <tr>
                    <th>القسم الخاص</th>
                    <td>{student.department || st.departmentName}</td>
                    <th>الرقم الجامعي</th>
                    <td>{student.uniId || '—'}</td>
                  </tr>
                  <tr>
                    <th>الكروب / المرحلة</th>
                    <td>
                      {grp ? grp.name : '—'}
                      {student.stage ? ` — ${student.stage}` : ''}
                    </td>
                    <th>أيام الدوام</th>
                    <td>
                      {st.workDays.length} أيام ({dayNamesStr})
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Monthly Report Scope */}
            {reportScope === 'monthly' && activeMonth ? (
              <>
                <div className="pdf-section">
                  <strong style={{ color: '#0f172a', fontSize: '13px' }}>
                    ثانياً: ملخص شهر {activeMonth.monthLabel}:
                  </strong>
                  <table className="pdf-table">
                    <thead>
                      <tr>
                        <th>الشهر</th>
                        <th>أيام الدوام المجدولة</th>
                        <th>أيام الحضور</th>
                        <th>أيام الغياب</th>
                        <th>نسبة الالتزام</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{activeMonth.monthLabel}</td>
                        <td>{activeMonth.scheduled} يوم</td>
                        <td style={{ color: '#15803d', fontWeight: 700 }}>
                          {activeMonth.present} يوم
                        </td>
                        <td style={{ color: '#b91c1c', fontWeight: 700 }}>
                          {activeMonth.absent} يوم
                        </td>
                        <td>
                          <strong>{activeMonth.attendancePct}%</strong>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {ecgList.map(({ month, imgUrl }) => (
                  <div
                    key={month.monthKey}
                    className="pdf-section"
                    style={{
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      padding: '12px',
                      backgroundColor: '#ffffff',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '12px',
                        fontWeight: 700,
                        marginBottom: '8px',
                        color: '#1e293b',
                      }}
                    >
                      <span>مخطط الانتظام الشهري (ECG) — {month.monthLabel}</span>
                      <span>الأخضر: حضور | الأحمر: غياب</span>
                    </div>
                    <img
                      src={imgUrl}
                      alt={`ECG ${month.monthLabel}`}
                      style={{ width: '100%', height: 'auto', display: 'block' }}
                    />
                  </div>
                ))}

                <div className="pdf-section">
                  <strong style={{ color: '#0f172a', fontSize: '13px' }}>
                    ثالثاً: السجل اليومي لشهر {activeMonth.monthLabel}:
                  </strong>
                  <table className="pdf-table">
                    <thead>
                      <tr>
                        <th>التاريخ</th>
                        <th>نوع اليوم</th>
                        <th>حالة الطالب</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeMonth.days
                        .filter((d) => d.status === 'present' || d.status === 'absent')
                        .map((d) => (
                          <tr key={d.date}>
                            <td>{d.date}</td>
                            <td>يوم دوام</td>
                            <td
                              style={{
                                color: d.status === 'present' ? '#15803d' : '#b91c1c',
                                fontWeight: 700,
                              }}
                            >
                              {d.status === 'present' ? 'حاضر' : 'غائب'}
                            </td>
                          </tr>
                        ))}
                      {activeMonth.days.filter(
                        (d) => d.status === 'present' || d.status === 'absent',
                      ).length === 0 && (
                        <tr>
                          <td colSpan={3}>لا توجد أيام دوام مسجلة في هذا الشهر حتى الآن.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <>
                {/* Full Yearly Report Scope */}
                <div className="pdf-section">
                  <strong style={{ color: '#0f172a', fontSize: '13px' }}>
                    ثانياً: الإحصائية الإجمالية للعام الدراسي:
                  </strong>
                  <table className="pdf-table">
                    <thead>
                      <tr>
                        <th>أيام العام الكلية</th>
                        <th>الأيام المنقضية</th>
                        <th>أيام الحضور</th>
                        <th>أيام الغياب</th>
                        <th>نسبة الحضور</th>
                        <th>نسبة الغياب</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{timeline.totalYearDays} يوم</td>
                        <td>{timeline.scheduledSoFar} يوم</td>
                        <td style={{ color: '#15803d', fontWeight: 700 }}>
                          {timeline.present} يوم
                        </td>
                        <td style={{ color: '#b91c1c', fontWeight: 700 }}>
                          {timeline.absent} يوم
                        </td>
                        <td style={{ color: '#15803d', fontWeight: 700 }}>
                          <strong>{timeline.attendancePct}%</strong>
                        </td>
                        <td>
                          <strong>{timeline.absencePct}%</strong>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="pdf-section">
                  <strong style={{ color: '#0f172a', fontSize: '13px' }}>
                    ثالثاً: أرشيف الأسبوع الأول ({week1 ? week1.label : ''}):
                  </strong>
                  <table className="pdf-table">
                    <thead>
                      <tr>
                        <th>التاريخ</th>
                        <th>اليوم</th>
                        <th>نوع اليوم</th>
                        <th>الحالة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {week1 ? (
                        week1.days.map((d) => (
                          <tr key={d.date}>
                            <td>{d.date}</td>
                            <td>{d.dayName}</td>
                            <td>{d.isScheduled ? 'دوام' : 'عطلة'}</td>
                            <td
                              style={{
                                color:
                                  d.status === 'present'
                                    ? '#15803d'
                                    : d.status === 'absent'
                                      ? '#b91c1c'
                                      : '#475569',
                                fontWeight:
                                  d.status === 'present' || d.status === 'absent' ? 700 : 400,
                              }}
                            >
                              {d.status === 'present'
                                ? 'حاضر'
                                : d.status === 'absent'
                                  ? 'غائب'
                                  : d.status === 'future'
                                    ? 'قادم'
                                    : 'عطلة'}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4}>لا توجد بيانات</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="pdf-section">
                  <strong style={{ color: '#0f172a', fontSize: '13px' }}>
                    رابعاً: ملخص الحضور والغياب الشهري:
                  </strong>
                  <table className="pdf-table">
                    <thead>
                      <tr>
                        <th>الشهر</th>
                        <th>أيام الدوام</th>
                        <th>الحضور</th>
                        <th>الغياب</th>
                        <th>نسبة الالتزام</th>
                      </tr>
                    </thead>
                    <tbody>
                      {timeline.months.map((m) => (
                        <tr key={m.monthKey}>
                          <td>{m.monthLabel}</td>
                          <td>{m.scheduled}</td>
                          <td>{m.present}</td>
                          <td>{m.absent}</td>
                          <td>{m.attendancePct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div style={{ marginBottom: '16px' }}>
                  <strong
                    style={{
                      color: '#0f172a',
                      fontSize: '13px',
                      display: 'block',
                      marginBottom: '8px',
                    }}
                  >
                    خامساً: المخطط الشهري النظيف للحضور والغياب (ECG):
                  </strong>
                  {ecgList.map(({ month, imgUrl }) => (
                    <div
                      key={month.monthKey}
                      className="pdf-section"
                      style={{
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        padding: '10px',
                        marginBottom: '12px',
                        backgroundColor: '#ffffff',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '12px',
                          fontWeight: 700,
                          marginBottom: '6px',
                          color: '#1e293b',
                        }}
                      >
                        <span>{month.monthLabel}</span>
                        <span>
                          دوام: {month.scheduled} | حضور: {month.present} | غياب: {month.absent} |
                          التزام: {month.attendancePct}%
                        </span>
                      </div>
                      <img
                        src={imgUrl}
                        alt={`ECG ${month.monthLabel}`}
                        style={{ width: '100%', height: 'auto', display: 'block' }}
                      />
                    </div>
                  ))}
                </div>

                <div className="pdf-section">
                  <strong style={{ color: '#15803d', fontSize: '13px' }}>
                    سادساً: سجل تواريخ الحضور التفصيلي ({timeline.presentDates.length} يوم):
                  </strong>
                  <table className="pdf-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>تاريخ الحضور</th>
                        <th>اليوم</th>
                      </tr>
                    </thead>
                    <tbody>
                      {timeline.presentDates.length > 0 ? (
                        timeline.presentDates.map((d, i) => (
                          <tr key={d.date}>
                            <td>{i + 1}</td>
                            <td>{d.date}</td>
                            <td>{d.dayName}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={3}>لا توجد تواريخ حضور مسجلة</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="pdf-section">
                  <strong style={{ color: '#b91c1c', fontSize: '13px' }}>
                    سابعاً: سجل تواريخ الغياب التفصيلي ({timeline.absentDates.length} يوم):
                  </strong>
                  <table className="pdf-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>تاريخ الغياب</th>
                        <th>اليوم</th>
                      </tr>
                    </thead>
                    <tbody>
                      {timeline.absentDates.length > 0 ? (
                        timeline.absentDates.map((d, i) => (
                          <tr key={d.date}>
                            <td>{i + 1}</td>
                            <td>{d.date}</td>
                            <td>{d.dayName}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={3}>لا توجد أيام غياب مسجلة</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
