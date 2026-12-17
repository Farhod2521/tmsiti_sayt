import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import toast from "react-hot-toast";
import { CloseIcon, DownloadIcon, ExternalLinkIcon, SearchIcon } from "@/components/icons/docs";
import { makeZip, safeFileName } from "@/utils/zip-store";
import { searchNorm } from "@/utils/translit";

// Admin panel -> Sertifikatlar: malaka oshirish sertifikatlari jadvali.
// Belgilangan odamlarning sertifikatlari PDF ko'rinishida bitta ZIP faylga yig'ib yuklanadi.
// Ro'yxat: GET /api/shnq-admin/certificates/ (?refresh=1 — ad.tmsiti.uz dan qayta yig'ish)
// PDF: brauzer to'g'ridan-to'g'ri ad.tmsiti.uz dan oladi (CORS ochiq) va ZIP ni shu yerda yasaydi.

const card = "bg-white rounded-[18px] border border-[#EEF2FA] shadow-[0_8px_30px_rgba(16,42,116,0.06)]";
const input =
  "w-full h-[44px] px-4 rounded-[12px] border border-[#DCE3F0] text-[14px] text-[#0B1A4F] placeholder:text-[#8A95B0] outline-none focus:border-[#1D5BE8] focus:ring-4 focus:ring-[#1D5BE8]/10 transition bg-white";

const PARALLEL = 3; // sertifikatlar serveri ko'p parallel so'rovni ko'tarmaydi — ko'paytirmang

const errorText = (err, fallback) => err?.response?.data?.detail || (err?.response ? fallback : "Server bilan aloqa yo'q");

const formatTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const RefreshIcon = ({ className }) => (
  <svg viewBox={"0 0 24 24"} className={className} fill={"none"} stroke={"currentColor"} strokeWidth={"2"} strokeLinecap={"round"} strokeLinejoin={"round"}>
    <path d={"M21 12a9 9 0 1 1-2.64-6.36"} />
    <path d={"M21 3v6h-6"} />
  </svg>
);

const Checkbox = ({ checked, indeterminate, onChange, label }) => {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type={"checkbox"}
      checked={checked}
      onChange={onChange}
      aria-label={label}
      className={"w-[18px] h-[18px] rounded-[5px] accent-[#1D5BE8] cursor-pointer align-middle"}
    />
  );
};

const CertificatesPanel = ({ client }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [course, setCourse] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [progress, setProgress] = useState(null); // { done, total, failed }
  const cancelRef = useRef(false);

  const load = (refresh = false) => {
    setLoading(true);
    client
      .get("shnq-admin/certificates/", { params: refresh ? { refresh: 1 } : {} })
      .then(({ data: res }) => {
        setData(res);
        if (refresh) toast.success(`Ro'yxat yangilandi: ${res.items.length} ta sertifikat`);
      })
      .catch((err) => toast.error(errorText(err, "Ro'yxatni yuklab bo'lmadi")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  const items = useMemo(() => data?.items || [], [data]);
  const courses = useMemo(() => [...new Set(items.map((x) => x.course).filter(Boolean))].sort(), [items]);
  const byNumber = useMemo(() => new Map(items.map((x) => [x.number, x])), [items]);

  const rows = useMemo(() => {
    const q = searchNorm(search.trim());
    return items.filter(
      (x) =>
        (!course || x.course === course) &&
        (!q || searchNorm(`${x.number} ${x.full_name} ${x.course}`).includes(q))
    );
  }, [items, search, course]);

  const selectedInRows = rows.filter((x) => selected.has(x.number)).length;
  const allChecked = rows.length > 0 && selectedInRows === rows.length;

  const toggle = (number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(number)) next.delete(number);
      else next.add(number);
      return next;
    });

  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      rows.forEach((x) => (allChecked ? next.delete(x.number) : next.add(x.number)));
      return next;
    });

  const pdfUrl = (number) => `${data?.pdf_base}/${number}/?type=pdf`;

  const downloadZip = async () => {
    const list = [...selected].map((n) => byNumber.get(n)).filter(Boolean);
    if (!list.length) return;
    cancelRef.current = false;
    const files = [];
    const failed = [];
    let done = 0;
    setProgress({ done: 0, total: list.length, failed: 0 });

    let cursor = 0;
    const worker = async () => {
      while (cursor < list.length && !cancelRef.current) {
        const item = list[cursor];
        cursor += 1;
        try {
          const res = await fetch(pdfUrl(item.number));
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const bytes = new Uint8Array(await res.arrayBuffer());
          files.push({ name: `${safeFileName(`${item.number} - ${item.full_name || "sertifikat"}`)}.pdf`, data: bytes, number: item.number });
        } catch (e) {
          failed.push(item);
        }
        done += 1;
        setProgress({ done, total: list.length, failed: failed.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, list.length) }, worker));

    if (cancelRef.current) {
      setProgress(null);
      toast("Yuklash bekor qilindi", { icon: "⏹" });
      return;
    }
    if (!files.length) {
      setProgress(null);
      toast.error("Sertifikatlarni yuklab bo'lmadi. Sertifikatlar serveri javob bermayapti.");
      return;
    }

    files.sort((a, b) => a.number.localeCompare(b.number));
    if (failed.length) {
      const text = `Quyidagi sertifikatlarni yuklab bo'lmadi (server xato berdi):\r\n\r\n${failed
        .map((x) => `${x.number} - ${x.full_name}`)
        .join("\r\n")}\r\n`;
      files.push({ name: "yuklanmaganlar.txt", data: new TextEncoder().encode(`﻿${text}`) });
    }

    const blob = makeZip(files);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `sertifikatlar_${new Date().toISOString().slice(0, 10)}_${files.length - (failed.length ? 1 : 0)}ta.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setProgress(null);

    if (failed.length) toast.error(`${failed.length} ta sertifikat yuklanmadi — ro'yxati ZIP ichida (yuklanmaganlar.txt)`, { duration: 6000 });
    else toast.success(`${files.length} ta sertifikat yuklab olindi`);
  };

  const busy = !!progress;
  const percent = progress ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className={"space-y-5"}>
      {/* Yuqori statistika */}
      <div className={"grid grid-cols-2 lg:grid-cols-4 gap-3"}>
        {[
          ["Jami sertifikatlar", items.length, "text-[#0B1A4F]"],
          ["Kurslar", courses.length, "text-[#1D5BE8]"],
          ["Belgilangan", selected.size, "text-[#1E9E62]"],
          ["Serverda xato beradi", data?.broken?.length ?? 0, "text-[#E5484D]"],
        ].map(([label, value, cls]) => (
          <div key={label} className={clsx(card, "p-4")}>
            <p className={clsx("text-[22px] font-extrabold leading-tight", cls)}>{data ? value : "—"}</p>
            <p className={"text-[13px] text-[#5B6788]"}>{label}</p>
          </div>
        ))}
      </div>

      <div className={clsx(card, "overflow-hidden")}>
        {/* Boshqaruv paneli */}
        <div className={"p-4 border-b border-[#EEF2FA] flex flex-col xl:flex-row gap-3 xl:items-center"}>
          <div className={"relative flex-1 min-w-0"}>
            <SearchIcon className={"w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#8A95B0]"} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={"F.I.O., raqam yoki kurs nomi bo'yicha qidirish..."}
              className={clsx(input, "pl-10")}
            />
          </div>
          <select value={course} onChange={(e) => setCourse(e.target.value)} className={clsx(input, "xl:w-[300px] cursor-pointer")}>
            <option value={""}>Barcha kurslar</option>
            {courses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type={"button"}
            onClick={() => load(true)}
            disabled={loading || busy}
            title={"Sertifikatlar serveridan ro'yxatni qaytadan yig'ish"}
            className={"h-[44px] px-4 rounded-[12px] border border-[#DCE3F0] text-[14px] font-medium text-[#0B1A4F] hover:border-[#1D5BE8] hover:text-[#1D5BE8] disabled:opacity-50 flex items-center justify-center gap-2 whitespace-nowrap transition-colors"}
          >
            <RefreshIcon className={clsx("w-4 h-4", loading && "animate-spin")} />
            {loading ? "Yig'ilmoqda..." : "Ro'yxatni yangilash"}
          </button>
        </div>

        {/* Tanlov va yuklash */}
        <div className={"px-4 py-3 border-b border-[#EEF2FA] bg-[#F8FAFE] flex flex-wrap items-center gap-3"}>
          <p className={"text-[14px] text-[#5B6788] flex-1 min-w-[200px]"}>
            {selected.size ? (
              <>
                <span className={"font-bold text-[#0B1A4F]"}>{selected.size} ta</span> sertifikat belgilandi
              </>
            ) : (
              "Yuklab olish uchun jadvaldan odamlarni belgilang"
            )}
            {data?.scanned_at && <span className={"ml-3 text-[12px] text-[#8A95B0]"}>Ro'yxat: {formatTime(data.scanned_at)}</span>}
          </p>
          {selected.size > 0 && !busy && (
            <button
              type={"button"}
              onClick={() => setSelected(new Set())}
              className={"h-10 px-3 rounded-[10px] text-[13px] font-medium text-[#5B6788] hover:bg-[#EEF2FA] flex items-center gap-1.5"}
            >
              <CloseIcon className={"w-4 h-4"} /> Tanlovni tozalash
            </button>
          )}
          {busy ? (
            <div className={"flex items-center gap-3 min-w-[320px]"}>
              <div className={"flex-1"}>
                <div className={"flex justify-between text-[12px] text-[#5B6788] mb-1"}>
                  <span>
                    Yuklanmoqda: {progress.done} / {progress.total}
                    {progress.failed > 0 && <span className={"text-[#E5484D]"}> · {progress.failed} ta xato</span>}
                  </span>
                  <span className={"font-semibold text-[#1D5BE8]"}>{percent}%</span>
                </div>
                <div className={"h-2 rounded-full bg-[#E4EEFF] overflow-hidden"}>
                  <div className={"h-full bg-[#1D5BE8] transition-all"} style={{ width: `${percent}%` }} />
                </div>
              </div>
              <button
                type={"button"}
                onClick={() => {
                  cancelRef.current = true;
                }}
                className={"h-10 px-3 rounded-[10px] border border-[#F3C5C7] text-[13px] font-medium text-[#E5484D] hover:bg-[#FDECEC]"}
              >
                To'xtatish
              </button>
            </div>
          ) : (
            <button
              type={"button"}
              onClick={downloadZip}
              disabled={!selected.size}
              className={"h-10 px-4 rounded-[10px] bg-[#1D5BE8] text-white text-[14px] font-semibold flex items-center gap-2 hover:bg-[#1749C4] disabled:opacity-40 disabled:cursor-not-allowed shadow-[0_6px_18px_rgba(29,91,232,0.3)] transition-colors"}
            >
              <DownloadIcon className={"w-5 h-5"} />
              ZIP qilib yuklash (PDF)
            </button>
          )}
        </div>

        {/* Jadval */}
        <div className={"overflow-auto max-h-[calc(100vh-380px)] min-h-[320px]"}>
          <table className={"w-full text-[14px]"}>
            <thead className={"sticky top-0 z-10 bg-white"}>
              <tr className={"text-left text-[12px] uppercase tracking-wide text-[#8A95B0] border-b border-[#EEF2FA]"}>
                <th className={"w-12 px-4 py-3"}>
                  <Checkbox
                    checked={allChecked}
                    indeterminate={selectedInRows > 0 && !allChecked}
                    onChange={toggleAll}
                    label={"Hammasini belgilash"}
                  />
                </th>
                <th className={"px-3 py-3 font-semibold"}>Raqam</th>
                <th className={"px-3 py-3 font-semibold"}>F.I.O.</th>
                <th className={"px-3 py-3 font-semibold"}>Kurs nomi</th>
                <th className={"px-3 py-3 font-semibold"}>O'qish davri</th>
                <th className={"px-3 py-3 font-semibold"}>Soat</th>
                <th className={"px-3 py-3 font-semibold"}>Sana</th>
                <th className={"px-4 py-3 font-semibold text-right"}>Amallar</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((x) => {
                const checked = selected.has(x.number);
                return (
                  <tr
                    key={x.number}
                    onClick={() => !busy && toggle(x.number)}
                    className={clsx(
                      "border-b border-[#F1F4FA] cursor-pointer transition-colors",
                      checked ? "bg-[#EEF4FF]" : "hover:bg-[#F8FAFE]"
                    )}
                  >
                    <td className={"px-4 py-3"} onClick={(e) => e.stopPropagation()}>
                      <Checkbox checked={checked} onChange={() => !busy && toggle(x.number)} label={x.full_name} />
                    </td>
                    <td className={"px-3 py-3 font-mono text-[13px] text-[#5B6788]"}>{x.number}</td>
                    <td className={"px-3 py-3 font-semibold text-[#0B1A4F] whitespace-nowrap"}>{x.full_name || "—"}</td>
                    <td className={"px-3 py-3 text-[#0B1A4F] min-w-[220px]"}>{x.course || "—"}</td>
                    <td className={"px-3 py-3 text-[#5B6788] whitespace-nowrap"}>{x.period || "—"}</td>
                    <td className={"px-3 py-3 text-[#5B6788] whitespace-nowrap"}>{x.hours || "—"}</td>
                    <td className={"px-3 py-3 text-[#5B6788] whitespace-nowrap"}>{x.date || "—"}</td>
                    <td className={"px-4 py-3"} onClick={(e) => e.stopPropagation()}>
                      <div className={"flex items-center justify-end gap-1"}>
                        <a
                          href={pdfUrl(x.number)}
                          target={"_blank"}
                          rel={"noreferrer"}
                          title={"PDF yuklab olish"}
                          className={"w-9 h-9 rounded-[10px] flex items-center justify-center text-[#1D5BE8] hover:bg-[#E8F0FE]"}
                        >
                          <DownloadIcon className={"w-[18px] h-[18px]"} />
                        </a>
                        <Link
                          href={`/certificate/${x.number}`}
                          target={"_blank"}
                          title={"Sertifikat sahifasini ochish"}
                          className={"w-9 h-9 rounded-[10px] flex items-center justify-center text-[#5B6788] hover:bg-[#EEF2FA]"}
                        >
                          <ExternalLinkIcon className={"w-[18px] h-[18px]"} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {!rows.length && (
            <div className={"py-16 text-center text-[#5B6788]"}>
              {loading && !data
                ? "Ro'yxat sertifikatlar serveridan yig'ilmoqda — bu 10–20 soniya olishi mumkin..."
                : data
                ? "Hech narsa topilmadi"
                : "Ro'yxat yuklanmadi"}
            </div>
          )}
        </div>

        {data?.broken?.length > 0 && (
          <details className={"px-4 py-3 border-t border-[#EEF2FA] text-[13px] text-[#5B6788]"}>
            <summary className={"cursor-pointer select-none"}>
              {data.broken.length} ta sertifikat raqami mavjud, lekin sertifikatlar serveri ularni ochishda xato beradi (jadvalga kiritilmadi)
            </summary>
            <p className={"mt-2 font-mono text-[12px] leading-[1.7] break-words"}>{data.broken.join(", ")}</p>
          </details>
        )}
      </div>
    </div>
  );
};

export default CertificatesPanel;
