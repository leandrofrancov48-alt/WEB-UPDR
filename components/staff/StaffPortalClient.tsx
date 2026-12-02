"use client";

import { useState, useTransition, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Plus,
  Trash2,
  DollarSign,
  Briefcase,
  Shield,
  FileText,
  HelpCircle,
  ArrowRight,
  ExternalLink,
  Receipt,
  User,
  ShieldCheck,
  Sparkles,
  Info,
  FolderArchive,
  Paperclip,
  Upload,
  Loader2,
  ChevronDown,
  Bell,
} from "lucide-react";
import { StaffSector, ShiftType, ShiftStatus } from "@prisma/client";
import {
  createStaffShiftsBatch,
  deleteMyStaffShift,
  getMyStaffData,
  updateMyStaffCuit,
  updateStaffShiftFactura,
} from "@/lib/actions/staffActions";
import {
  formatCuitDisplay,
  formatCuitInput,
  hasValidCuit,
  normalizeCuitDigits,
} from "@/lib/cuit";

const SECTOR_LABELS: Record<StaffSector, { label: string; icon: string; color: string }> = {
  VIDEO: { label: "Técnica de Video", icon: "📹", color: "from-blue-500/20 to-cyan-500/20 text-cyan-400 border-cyan-500/30" },
  SONIDO: { label: "Técnica de Sonido", icon: "🎧", color: "from-purple-500/20 to-indigo-500/20 text-purple-400 border-purple-500/30" },
  PRODUCCION: { label: "Producción", icon: "🎬", color: "from-amber-500/20 to-yellow-500/20 text-amber-400 border-amber-500/30" },
  ILUMINACION: { label: "Iluminación", icon: "💡", color: "from-orange-500/20 to-amber-500/20 text-orange-400 border-orange-500/30" },
  STAGE: { label: "Stage / Plomos", icon: "🎸", color: "from-emerald-500/20 to-teal-500/20 text-emerald-400 border-emerald-500/30" },
  OTRO: { label: "Sector General", icon: "⚡", color: "from-neutral-500/20 to-zinc-500/20 text-neutral-300 border-neutral-500/30" },
};

const TIPO_LABELS: Record<ShiftType, { label: string; icon: string; badge: string }> = {
  UPDR: { label: "UPDR", icon: "📺", badge: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30" },
  TXLM: { label: "TXLM", icon: "🎬", badge: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30" },
  LA_BANDURRIA: { label: "LA BANDURRIA", icon: "🎸", badge: "bg-amber-500/10 text-amber-400 border-amber-500/30" },
  UPDF: { label: "UPDF", icon: "⚡", badge: "bg-purple-500/10 text-purple-400 border-purple-500/30" },
};

export const MOTIVOS_LIST = [
  { id: "PROGRAMA EXTRA UPDR", label: "PROGRAMA EXTRA UPDR", tipo: ShiftType.UPDR },
  { id: "PROGRAMA EXTRA LA BANDURRIA", label: "PROGRAMA EXTRA LA BANDURRIA", tipo: ShiftType.LA_BANDURRIA },
  { id: "PROGRAMA EXTRA TXLM", label: "PROGRAMA EXTRA TXLM", tipo: ShiftType.TXLM },
  { id: "PROGRAMA EXTRA UPDF", label: "PROGRAMA EXTRA UPDF", tipo: ShiftType.UPDF },
  { id: "SERVICIOS EXTRAS (EXTERNOS A UN PROGRAMA O SHOW)", label: "SERVICIOS EXTRAS (EXTERNOS A UN PROGRAMA O SHOW)", tipo: ShiftType.UPDR },
  { id: "ENSAYOS", label: "ENSAYOS", tipo: ShiftType.UPDR },
  { id: "PRUEBA DE SONIDO", label: "PRUEBA DE SONIDO", tipo: ShiftType.UPDR },
  { id: "SHOW EN VIVO 1PDR", label: "SHOW EN VIVO 1PDR", tipo: ShiftType.UPDR },
] as const;

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

const ALL_MONTHS = [
  { value: 1, label: "Enero" },
  { value: 2, label: "Febrero" },
  { value: 3, label: "Marzo" },
  { value: 4, label: "Abril" },
  { value: 5, label: "Mayo" },
  { value: 6, label: "Junio" },
  { value: 7, label: "Julio" },
  { value: 8, label: "Agosto" },
  { value: 9, label: "Septiembre" },
  { value: 10, label: "Octubre" },
  { value: 11, label: "Noviembre" },
  { value: 12, label: "Diciembre" },
];

function getAvailableMonths(year: number) {
  if (year <= 2026) {
    // A partir de noviembre de 2026
    return ALL_MONTHS.filter((m) => m.value >= 11);
  }
  return ALL_MONTHS;
}

function formatCurrency(amount: number) {
  const hasDecimals = Math.abs(amount % 1) > 1e-9;
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(date: string | Date) {
  const d = new Date(date);
  return d.toLocaleDateString("es-AR", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function formatArgentineCurrencyInput(raw: string): string {
  if (!raw) return "";
  const hasComma = raw.includes(",");
  let integerPart = "";
  let decimalPart = "";

  if (hasComma) {
    const parts = raw.split(",");
    integerPart = parts[0].replace(/\D/g, "");
    decimalPart = parts.slice(1).join("").replace(/\D/g, "").slice(0, 2);
  } else {
    integerPart = raw.replace(/\D/g, "");
  }

  // Quitar ceros a la izquierda innecesarios (ej: "05" -> "5", pero "0" se mantiene)
  integerPart = integerPart.replace(/^0+(?=\d)/, "");

  if (!integerPart && !decimalPart && !hasComma) return "";

  const formattedInteger = integerPart
    ? integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".")
    : "0";

  if (hasComma) {
    return decimalPart ? `${formattedInteger},${decimalPart}` : `${formattedInteger},`;
  }

  return formattedInteger;
}

function parseArgentineCurrency(value: string): number {
  if (!value) return 0;
  const clean = value.replace(/\./g, "").replace(/,/g, ".");
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
}

function getNextCursorPosition(
  oldVal: string,
  newFormattedVal: string,
  rawCursorPos: number
): number {
  const rawSubstr = oldVal.slice(0, rawCursorPos);
  const significantCharsCount = rawSubstr.replace(/[^\d,]/g, "").length;
  if (significantCharsCount === 0) return 0;
  let count = 0;
  for (let i = 0; i < newFormattedVal.length; i++) {
    if (/[\d,]/.test(newFormattedVal[i])) {
      count++;
    }
    if (count === significantCharsCount) {
      return i + 1;
    }
  }
  return newFormattedVal.length;
}

type StaffPortalProps = {
  initialData: Awaited<ReturnType<typeof getMyStaffData>>;
  rates: Array<{ sector: StaffSector; tipo: ShiftType; monto: number }>;
};

type ShiftDraftItem = {
  id: string;
  motivo: string;
  venue: string;
  tipo: ShiftType;
  fecha: string;
  monto: string;
  descripcion: string;
  comprobanteUrl: string;
  comprobanteName: string;
  uploadingEvidence: boolean;
};

function getDefaultFecha(): string {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return today < "2026-11-01" ? "2026-11-01" : today;
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return getDefaultFecha();
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days, 12, 0, 0));
  const next = d.toISOString().split("T")[0];
  return next < "2026-11-01" ? "2026-11-01" : next;
}

function makeDraftId(): string {
  return `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createDraftItem(base?: ShiftDraftItem): ShiftDraftItem {
  if (base) {
    return {
      id: makeDraftId(),
      motivo: base.motivo,
      venue: base.venue,
      tipo: base.tipo,
      fecha: addDaysToIsoDate(base.fecha, 1),
      monto: base.monto,
      descripcion: base.descripcion,
      comprobanteUrl: "",
      comprobanteName: "",
      uploadingEvidence: false,
    };
  }
  return {
    id: makeDraftId(),
    motivo: "PROGRAMA EXTRA UPDR",
    venue: "",
    tipo: ShiftType.UPDR,
    fecha: getDefaultFecha(),
    monto: "",
    descripcion: "",
    comprobanteUrl: "",
    comprobanteName: "",
    uploadingEvidence: false,
  };
}

export default function StaffPortalClient({ initialData, rates }: StaffPortalProps) {
  const [data, setData] = useState(initialData);
  const [isPending, startTransition] = useTransition();
  const [selectedMonth, setSelectedMonth] = useState(initialData.mes);
  const [selectedYear, setSelectedYear] = useState(initialData.anio);

  // Modal de nueva solicitud (1 o múltiples jornadas)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formItems, setFormItems] = useState<ShiftDraftItem[]>(() => [createDraftItem()]);
  const [evidenceMode, setEvidenceMode] = useState<"SHARED" | "INDIVIDUAL">("SHARED");
  const [sharedComprobanteUrl, setSharedComprobanteUrl] = useState<string>("");
  const [sharedComprobanteName, setSharedComprobanteName] = useState<string>("");
  const [uploadingSharedEvidence, setUploadingSharedEvidence] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Validación obligatoria de CUIT antes de habilitar acceso al panel
  const needsCuit = !hasValidCuit(data.staffMember.cuitCuil);
  const [cuitInput, setCuitInput] = useState("");
  const [cuitError, setCuitError] = useState<string | null>(null);
  const [savingCuit, setSavingCuit] = useState(false);

  const handleSaveCuit = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = normalizeCuitDigits(cuitInput);
    if (digits.length === 7 || digits.length === 8) {
      setCuitError(
        "Ingresaste tu DNI. Por favor ingresá tu CUIT completo de 11 dígitos (ej: 20-12345678-9)."
      );
      return;
    }
    if (!hasValidCuit(digits)) {
      setCuitError(
        "El CUIT debe tener exactamente 11 dígitos numéricos válidos (ej: 20-12345678-9)."
      );
      return;
    }

    setSavingCuit(true);
    setCuitError(null);
    try {
      const res = await updateMyStaffCuit(digits);
      setData((prev) => ({
        ...prev,
        staffMember: {
          ...prev.staffMember,
          cuitCuil: res.cuitCuil,
        },
      }));
      setCuitInput("");
    } catch (err: any) {
      setCuitError(err.message || "Error al guardar tu CUIT. Intentá nuevamente.");
    } finally {
      setSavingCuit(false);
    }
  };

  const sortedShifts = useMemo(() => {
    return [...data.shifts].sort((a, b) => {
      const osA = (a as any).numeroOS || "ZZZZ";
      const osB = (b as any).numeroOS || "ZZZZ";
      const cmp = osA.localeCompare(osB, undefined, { numeric: true });
      if (cmp !== 0) return cmp;
      return new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
    });
  }, [data.shifts]);

  // Sincronización silenciosa en segundo plano:
  // Actualiza automáticamente si el admin aprueba, rechaza o borra solicitudes, sin requerir F5
  const isFetchingRef = useRef(false);

  useEffect(() => {
    if (needsCuit || isModalOpen) return;
    let timer: NodeJS.Timeout;

    const fetchSilently = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (isFetchingRef.current || submitting) return;

      try {
        isFetchingRef.current = true;
        const refreshed = await getMyStaffData({ mes: selectedMonth, anio: selectedYear });
        if (refreshed) {
          setData((prev) => {
            if (JSON.stringify(prev) === JSON.stringify(refreshed)) {
              return prev;
            }
            return refreshed;
          });
        }
      } catch (err) {
        // Fallo silencioso en background
      } finally {
        isFetchingRef.current = false;
      }
    };

    // Consultar cada 3.5 segundos
    timer = setInterval(fetchSilently, 3500);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchSilently();
      }
    };
    const handleFocus = () => {
      fetchSilently();
    };

    window.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);

    return () => {
      clearInterval(timer);
      window.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, [selectedMonth, selectedYear, submitting, needsCuit, isModalOpen]);

  // Cambio de mes
  const handleMonthChange = (newMonth: number) => {
    setSelectedMonth(newMonth);
    startTransition(async () => {
      try {
        const refreshed = await getMyStaffData({ mes: newMonth, anio: selectedYear });
        setData(refreshed);
      } catch (err: any) {
        console.error("Error al cargar mes:", err);
      }
    });
  };

  // Cambio de año
  const handleYearChange = (newYear: number) => {
    const nextMonth = newYear <= 2026 && selectedMonth < 11 ? 11 : selectedMonth;
    setSelectedYear(newYear);
    setSelectedMonth(nextMonth);
    startTransition(async () => {
      try {
        const refreshed = await getMyStaffData({ mes: nextMonth, anio: newYear });
        setData(refreshed);
      } catch (err: any) {
        console.error("Error al cargar año:", err);
      }
    });
  };

  const handleOpenModal = () => {
    setErrorMsg(null);
    setFormItems([createDraftItem()]);
    setEvidenceMode("SHARED");
    setSharedComprobanteUrl("");
    setSharedComprobanteName("");
    setUploadingSharedEvidence(false);
    setIsModalOpen(true);
  };

  const updateDraftItem = (id: string, patch: Partial<ShiftDraftItem>) => {
    setFormItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleAddDraftItem = () => {
    setErrorMsg(null);
    setFormItems((prev) => {
      if (prev.length >= 31) return prev;
      const last = prev[prev.length - 1];
      return [...prev, createDraftItem(last)];
    });
  };

  const handleRemoveDraftItem = (id: string) => {
    setErrorMsg(null);
    setFormItems((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((it) => it.id !== id);
      if (next.length === 1 && evidenceMode === "INDIVIDUAL") {
        if (next[0].comprobanteUrl && !sharedComprobanteUrl) {
          setSharedComprobanteUrl(next[0].comprobanteUrl);
          setSharedComprobanteName(next[0].comprobanteName);
        }
        setEvidenceMode("SHARED");
      }
      return next;
    });
  };

  const handleSwitchEvidenceMode = (mode: "SHARED" | "INDIVIDUAL") => {
    setErrorMsg(null);
    if (mode === "INDIVIDUAL" && sharedComprobanteUrl) {
      // Conservar la evidencia ya subida en la primera jornada si aún no tenía una propia
      setFormItems((prev) =>
        prev.map((it, idx) =>
          idx === 0 && !it.comprobanteUrl
            ? { ...it, comprobanteUrl: sharedComprobanteUrl, comprobanteName: sharedComprobanteName }
            : it
        )
      );
    } else if (mode === "SHARED" && !sharedComprobanteUrl) {
      const firstWithEvidence = formItems.find((it) => it.comprobanteUrl);
      if (firstWithEvidence) {
        setSharedComprobanteUrl(firstWithEvidence.comprobanteUrl);
        setSharedComprobanteName(firstWithEvidence.comprobanteName);
      }
    }
    setEvidenceMode(mode);
  };

  const handleItemMontoChange = (itemId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const inputEl = e.target;
    const currentCursor = inputEl.selectionStart ?? raw.length;

    const formatted = formatArgentineCurrencyInput(raw);
    updateDraftItem(itemId, { monto: formatted });

    const nextCursor = getNextCursorPosition(raw, formatted, currentCursor);
    requestAnimationFrame(() => {
      if (inputEl) {
        inputEl.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const uploadEvidenceFile = async (file: File): Promise<{ url: string; originalFilename: string }> => {
    if (file.size > 10 * 1024 * 1024) {
      throw new Error("El archivo de evidencia supera el máximo permitido de 10 MB.");
    }
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/staff/upload-evidencia", {
      method: "POST",
      body: fd,
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || "Error al subir la evidencia");
    }
    return {
      url: json.url,
      originalFilename: json.originalFilename || file.name,
    };
  };

  const handleSharedEvidenceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingSharedEvidence(true);
    setErrorMsg(null);
    try {
      const uploaded = await uploadEvidenceFile(file);
      setSharedComprobanteUrl(uploaded.url);
      setSharedComprobanteName(uploaded.originalFilename);
    } catch (err: any) {
      setErrorMsg(err.message || "Error al subir el archivo de evidencia");
      setSharedComprobanteUrl("");
      setSharedComprobanteName("");
    } finally {
      setUploadingSharedEvidence(false);
      e.target.value = "";
    }
  };

  const handleItemEvidenceUpload = async (itemId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    updateDraftItem(itemId, { uploadingEvidence: true });
    setErrorMsg(null);
    try {
      const uploaded = await uploadEvidenceFile(file);
      updateDraftItem(itemId, {
        comprobanteUrl: uploaded.url,
        comprobanteName: uploaded.originalFilename,
        uploadingEvidence: false,
      });
    } catch (err: any) {
      setErrorMsg(err.message || "Error al subir el archivo de evidencia");
      updateDraftItem(itemId, {
        comprobanteUrl: "",
        comprobanteName: "",
        uploadingEvidence: false,
      });
    } finally {
      e.target.value = "";
    }
  };

  const isAnyEvidenceUploading =
    uploadingSharedEvidence || formItems.some((it) => it.uploadingEvidence);

  const totalDraftMonto = useMemo(
    () => formItems.reduce((acc, it) => acc + parseArgentineCurrency(it.monto), 0),
    [formItems]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAnyEvidenceUploading) {
      setErrorMsg("Esperá a que termine de subirse la evidencia.");
      return;
    }

    const useSharedEvidence = formItems.length === 1 || evidenceMode === "SHARED";
    if (useSharedEvidence && !sharedComprobanteUrl) {
      setErrorMsg(
        "La evidencia es obligatoria. Por favor adjuntá una foto, captura o PDF del presupuesto aprobado por el responsable."
      );
      return;
    }

    const payload: Array<{
      fecha: string;
      tipo: ShiftType;
      titulo: string;
      canal: string;
      descripcion: string;
      monto: number;
      comprobanteUrl: string;
    }> = [];

    for (let i = 0; i < formItems.length; i++) {
      const item = formItems[i];
      const prefix = formItems.length > 1 ? `Jornada #${i + 1}: ` : "";

      if (!item.fecha || item.fecha < "2026-11-01") {
        setErrorMsg(`${prefix}La fecha debe ser a partir del 1 de Noviembre de 2026.`);
        return;
      }

      const montoNum = parseArgentineCurrency(item.monto);
      if (!item.monto || isNaN(montoNum) || montoNum <= 0) {
        setErrorMsg(`${prefix}El monto a facturar debe ser mayor a $0.`);
        return;
      }

      const isShow = item.motivo === "SHOW EN VIVO 1PDR";
      if (isShow && !item.venue.trim()) {
        setErrorMsg(`${prefix}Por favor indicá el VENUE (lugar / evento) del show.`);
        return;
      }

      if (!item.descripcion.trim()) {
        setErrorMsg(
          `${prefix}El campo Tarea Realizada es obligatorio. Por favor detallá la tarea realizada.`
        );
        return;
      }

      const evidenceUrl = useSharedEvidence ? sharedComprobanteUrl : item.comprobanteUrl;
      if (!evidenceUrl) {
        setErrorMsg(
          `${prefix}La evidencia es obligatoria. Adjuntá una foto, captura o PDF del presupuesto aprobado por el responsable.`
        );
        return;
      }

      const finalTitulo = isShow ? `SHOW EN VIVO 1PDR: ${item.venue.trim()}` : item.motivo;
      const finalCanal = isShow ? item.venue.trim() : item.motivo;
      const finalTipo = isShow
        ? ShiftType.UPDR
        : MOTIVOS_LIST.find((m) => m.id === item.motivo)?.tipo || ShiftType.UPDR;

      payload.push({
        fecha: item.fecha,
        tipo: finalTipo,
        titulo: finalTitulo,
        canal: finalCanal,
        descripcion: item.descripcion.trim(),
        monto: montoNum,
        comprobanteUrl: evidenceUrl,
      });
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      await createStaffShiftsBatch(payload);

      // Cambiar al mes/año de la última jornada creada y refrescar lista
      const lastFecha = payload[payload.length - 1].fecha;
      const [createdYear, createdMonth] = lastFecha.split("-").map(Number);
      const targetYear = createdYear || selectedYear;
      const targetMonth = createdMonth || selectedMonth;
      setSelectedYear(targetYear);
      setSelectedMonth(targetMonth);

      const refreshed = await getMyStaffData({ mes: targetMonth, anio: targetYear });
      setData(refreshed);
      setIsModalOpen(false);
      // Resetear campos
      setFormItems([createDraftItem()]);
      setEvidenceMode("SHARED");
      setSharedComprobanteUrl("");
      setSharedComprobanteName("");
    } catch (err: any) {
      setErrorMsg(err.message || "Error al registrar la solicitud");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteShift = async (shiftId: string) => {
    if (!confirm("¿Estás seguro de que deseas eliminar esta jornada pendiente?")) return;

    startTransition(async () => {
      try {
        await deleteMyStaffShift(shiftId);
        const refreshed = await getMyStaffData({ mes: selectedMonth, anio: selectedYear });
        setData(refreshed);
      } catch (err: any) {
        alert(err.message || "Error al eliminar jornada");
      }
    });
  };

  const sectorInfo = SECTOR_LABELS[data.staffMember.sector] || SECTOR_LABELS.OTRO;

  // Bloqueo obligatorio hasta que el miembro de staff cargue su CUIT
  if (needsCuit) {
    const cuitDigitsCount = normalizeCuitDigits(cuitInput).length;
    return (
      <div className="min-h-screen bg-[#050b1a] text-white p-4 sm:p-6 md:p-10 font-sans relative overflow-hidden flex items-center justify-center">
        {/* Luces sutiles de fondo */}
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-brand-yellow/10 rounded-full blur-[140px] pointer-events-none"></div>
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-blue-500/10 rounded-full blur-[140px] pointer-events-none"></div>

        <div className="w-full max-w-md relative z-10 bg-gradient-to-br from-[#0b1530] via-[#091229] to-[#070e20] border border-brand-yellow/40 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-brand-yellow/10 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-bold uppercase tracking-wider">
              <Bell className="w-3.5 h-3.5 animate-bounce" />
              <span>Notificación Obligatoria</span>
            </div>

            <div className="w-14 h-14 rounded-2xl bg-brand-yellow/15 border border-brand-yellow/40 flex items-center justify-center text-brand-yellow shadow-lg shadow-brand-yellow/10">
              <ShieldCheck className="w-7 h-7" />
            </div>

            <h1 className="text-xl sm:text-2xl font-black text-white tracking-wide">
              Ingresá tu CUIT para continuar
            </h1>

            <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
              Hola <strong className="text-white">{data.staffMember.nombre}</strong>, antes de ingresar al{" "}
              <strong className="text-brand-yellow">Panel de Staff</strong> necesitamos que cargues tu número de{" "}
              <strong className="text-white">CUIT</strong> para completar tus datos de facturación y planillas de liquidación.
            </p>
          </div>

          <form onSubmit={handleSaveCuit} className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="staff-cuit-input"
                  className="block text-xs uppercase tracking-wider font-bold text-neutral-300"
                >
                  Número de CUIT
                </label>
                <span
                  className={`text-[11px] font-mono font-bold ${
                    cuitDigitsCount === 11 ? "text-emerald-400" : "text-neutral-400"
                  }`}
                >
                  {cuitDigitsCount} / 11 dígitos
                </span>
              </div>
              <input
                id="staff-cuit-input"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                placeholder="Ej: 20-12345678-9"
                value={cuitInput}
                onChange={(e) => {
                  setCuitError(null);
                  setCuitInput(formatCuitInput(e.target.value));
                }}
                maxLength={13}
                className="w-full bg-black/50 border border-white/20 rounded-xl px-4 py-3 text-white text-base font-mono font-bold tracking-wider text-center focus:outline-none focus:border-brand-yellow placeholder:text-neutral-500 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal"
                required
              />
              <p className="text-[11px] text-neutral-400 mt-1.5 text-center">
                Ingresá los 11 dígitos de tu CUIT (con o sin guiones).
              </p>
            </div>

            {cuitError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{cuitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={savingCuit || cuitDigitsCount !== 11}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-brand-yellow hover:bg-yellow-400 disabled:bg-brand-yellow/40 disabled:cursor-not-allowed text-black font-black text-sm transition-all shadow-lg shadow-brand-yellow/20 active:scale-[0.99]"
            >
              {savingCuit ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Guardando CUIT...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Guardar CUIT y habilitar panel</span>
                </>
              )}
            </button>
          </form>

          <div className="pt-3 border-t border-white/10 flex flex-col items-center gap-2.5 text-center">
            <p className="text-[11px] text-neutral-400">
              Se solicita por única vez. Al guardarlo, el panel se habilitará de inmediato y no volverás a ver este aviso.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors"
            >
              <span>← Volver a la web</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050b1a] text-white p-4 sm:p-6 md:p-10 font-sans relative overflow-hidden">
      {/* Luces sutiles de fondo */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-brand-yellow/5 rounded-full blur-[140px] pointer-events-none"></div>
      <div className="absolute top-1/2 -right-40 w-96 h-96 bg-blue-500/5 rounded-full blur-[140px] pointer-events-none"></div>

      <div className="max-w-6xl mx-auto w-full relative z-10 space-y-8">
        {/* Barra superior de navegación / identidad */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border bg-gradient-to-r ${sectorInfo.color}`}>
                <span>{sectorInfo.icon}</span>
                <span>{sectorInfo.label}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-neutral-400">
                <User className="w-3 h-3 text-neutral-400" />
                <span>{data.staffMember.nombre} {data.staffMember.apellido}</span>
              </span>
              {data.staffMember.cuitCuil && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-mono text-neutral-300">
                  <span className="text-neutral-500 font-sans">CUIT:</span>
                  <span>{formatCuitDisplay(data.staffMember.cuitCuil)}</span>
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-4xl font-black text-white tracking-wide">
              Panel de Jornadas Extras
            </h1>
            <p className="text-xs sm:text-sm text-neutral-400 mt-1">
              Carga tus shows, programas extras y ensayos para la liquidación mensual.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {data.isAdminPagos && (
              <Link
                href="/control-updr-admin/jornadas"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-brand-yellow to-yellow-500 hover:from-yellow-400 hover:to-yellow-500 text-black font-bold text-xs shadow-md shadow-brand-yellow/20 transition-all hover:scale-105"
              >
                <span>👑 Panel Aprobación de Extras</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white border border-white/10 text-xs transition-colors"
            >
              <span>← Web</span>
            </Link>
          </div>
        </div>

        {/* Banner para Administradora de Extras */}
        {data.isAdminPagos && (
          <div className="bg-gradient-to-r from-amber-500/20 via-brand-yellow/15 to-amber-500/10 border border-brand-yellow/40 rounded-3xl p-5 sm:p-6 backdrop-blur-md shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-yellow/20 text-brand-yellow text-xs font-bold border border-brand-yellow/40">
                <span>👑</span>
                <span>Rol Administradora de Extras y Pagos</span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-white">
                Revisión, Aprobación y Gestión de Solicitudes
              </h2>
              <p className="text-xs text-neutral-300 max-w-xl">
                Tenés permisos especiales para revisar las jornadas cargadas por todo el personal de staff, aprobar o rechazar solicitudes, ver los montos consolidados y exportar a Excel.
              </p>
            </div>
            <Link
              href="/control-updr-admin/jornadas"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-yellow hover:bg-yellow-400 text-black font-black text-xs transition-all hover:scale-105 shadow-md shadow-brand-yellow/20 shrink-0"
            >
              <span>Abrir Panel de Revisión</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {/* Selector de Mes y Botón de Cargar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-5 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <Calendar className="w-5 h-5 text-brand-yellow" />
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-neutral-400 font-medium uppercase tracking-wider">Período:</span>
              <select
                value={selectedMonth}
                onChange={(e) => handleMonthChange(Number(e.target.value))}
                className="bg-black/40 border border-white/20 rounded-lg px-3 py-1.5 text-sm text-white font-semibold focus:outline-none focus:border-brand-yellow"
              >
                {getAvailableMonths(selectedYear).map((m) => (
                  <option key={m.value} value={m.value} className="bg-neutral-900 text-white">
                    {m.label}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => handleYearChange(Number(e.target.value))}
                className="bg-black/40 border border-white/20 rounded-lg px-3 py-1.5 text-sm text-white font-semibold focus:outline-none focus:border-brand-yellow"
              >
                {Array.from(new Set([2026, 2027, 2028, selectedYear, Math.max(2026, initialData.anio)]))
                  .sort((a, b) => a - b)
                  .map((y) => (
                    <option key={y} value={y} className="bg-neutral-900 text-white">
                      {y}
                    </option>
                  ))}
              </select>
            </div>
            {isPending && (
              <span className="text-xs text-brand-yellow animate-pulse flex items-center gap-1">
                <Clock className="w-3 h-3" /> Cargando...
              </span>
            )}
          </div>

          <button
            onClick={handleOpenModal}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-brand-yellow to-yellow-500 text-black font-bold text-sm transition-all hover:scale-[1.02] shadow-lg shadow-brand-yellow/20 active:scale-95"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>Cargar Nueva Jornada</span>
          </button>
        </div>

        {/* Tarjetas de Resumen Mensual (KPIs) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Total Aprobado */}
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5 backdrop-blur-md relative overflow-hidden">
            <div className="flex items-center justify-between text-emerald-400 mb-2">
              <span className="text-xs uppercase tracking-wider font-bold">Total Aprobado</span>
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-emerald-300">
              {formatCurrency(data.stats.totalAprobado)}
            </div>
            <p className="text-[11px] text-emerald-400/80 mt-1">
              {data.stats.aprobadasCount} jornada{data.stats.aprobadasCount === 1 ? "" : "s"} confirmada{data.stats.aprobadasCount === 1 ? "" : "s"} para liquidar
            </p>
          </div>

          {/* Total Pendiente */}
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 backdrop-blur-md relative overflow-hidden">
            <div className="flex items-center justify-between text-amber-400 mb-2">
              <span className="text-xs uppercase tracking-wider font-bold">En Revisión</span>
              <Clock className="w-5 h-5" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-amber-300">
              {formatCurrency(data.stats.totalPendiente)}
            </div>
            <p className="text-[11px] text-amber-400/80 mt-1">
              {data.stats.pendientesCount} jornada{data.stats.pendientesCount === 1 ? "" : "s"} pendiente{data.stats.pendientesCount === 1 ? "" : "s"} de aprobación
            </p>
          </div>

          {/* Total Rechazado o Estadísticas */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-md relative overflow-hidden">
            <div className="flex items-center justify-between text-neutral-400 mb-2">
              <span className="text-xs uppercase tracking-wider font-bold">Total Cargadas</span>
              <Briefcase className="w-5 h-5 text-neutral-400" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-white">
              {data.stats.totalJornadas}
            </div>
            <p className="text-[11px] text-neutral-400 mt-1">
              {MESES[selectedMonth - 1]} {selectedYear}
            </p>
          </div>
        </div>

        {/* Lista de Jornadas del Mes */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-brand-yellow" />
              <span>Jornadas de {MESES[selectedMonth - 1]}</span>
            </h2>
            <span className="text-xs text-neutral-400">
              {data.shifts.length} registro{data.shifts.length === 1 ? "" : "s"}
            </span>
          </div>

          {data.shifts.length === 0 ? (
            <div className="bg-white/5 border border-dashed border-white/15 rounded-3xl p-10 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-white/5 flex items-center justify-center text-neutral-400">
                <Calendar className="w-7 h-7" />
              </div>
              <div className="max-w-md mx-auto">
                <h3 className="text-base font-semibold text-white">No tenés jornadas cargadas en este mes</h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Tocá el botón "Cargar Nueva Jornada" para registrar tus shows, ensayos o coberturas extras realizadas en {MESES[selectedMonth - 1]}.
                </p>
              </div>
              <button
                onClick={handleOpenModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-yellow/10 hover:bg-brand-yellow/20 text-brand-yellow border border-brand-yellow/30 text-xs font-bold transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Cargar primera jornada</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {sortedShifts.map((shift) => {
                const tipoInfo = TIPO_LABELS[shift.tipo] || TIPO_LABELS.UPDR;
                return (
                  <div
                    key={shift.id}
                    className={`bg-white/5 border rounded-2xl p-4 sm:p-5 backdrop-blur-md transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                      shift.status === ShiftStatus.APROBADO
                        ? "border-emerald-500/20 hover:border-emerald-500/40"
                        : shift.status === ShiftStatus.RECHAZADO
                        ? "border-red-500/30 hover:border-red-500/50 bg-red-500/5"
                        : "border-white/10 hover:border-white/20"
                    }`}
                  >
                    {/* Info principal */}
                    <div className="flex items-start gap-4">
                      {/* Fecha box */}
                      <div className="bg-black/40 border border-white/10 rounded-xl p-2.5 text-center min-w-[70px] shrink-0">
                        <div className="text-[10px] uppercase font-bold text-neutral-400">
                          {formatDate(shift.fecha).split(" ")[0]}
                        </div>
                        <div className="text-base sm:text-lg font-black text-white">
                          {new Date(shift.fecha).getUTCDate()}
                        </div>
                        <div className="text-[10px] uppercase text-brand-yellow font-semibold">
                          {MESES[new Date(shift.fecha).getUTCMonth()].slice(0, 3)}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${tipoInfo.badge}`}>
                            {tipoInfo.icon} {tipoInfo.label}
                          </span>
                          {(shift as any).numeroOS && (
                            <span className="inline-flex items-center gap-1 text-[11px] bg-brand-yellow/15 border border-brand-yellow/30 text-brand-yellow px-2 py-0.5 rounded-md font-mono font-bold">
                              <span>N° OS: {(shift as any).numeroOS}</span>
                            </span>
                          )}
                        </div>

                        <h3 className="text-base sm:text-lg font-bold text-white">
                          {shift.titulo}
                        </h3>

                        {shift.descripcion && (
                          <p className="text-xs text-neutral-300 max-w-2xl leading-relaxed">
                            {shift.descripcion}
                          </p>
                        )}

                        {shift.comprobanteUrl && (
                          <div className="pt-1">
                            <a
                              href={shift.comprobanteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-[11px] font-semibold transition-colors"
                            >
                              <Paperclip className="w-3 h-3" />
                              <span>Ver Evidencia Adjunta</span>
                              <ExternalLink className="w-3 h-3 opacity-75" />
                            </a>
                          </div>
                        )}

                        {/* Motivo de rechazo si aplica */}
                        {shift.status === ShiftStatus.RECHAZADO && (
                          <div className="inline-flex items-start gap-1.5 p-2 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 mt-2">
                            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                            <div>
                              <span className="font-bold">Motivo de rechazo:</span> {shift.motivoRechazo || "Sin observaciones adicionales"}
                            </div>
                          </div>
                        )}

                        {/* Detalle de aprobación si aplica */}
                        {shift.status === ShiftStatus.APROBADO && shift.aprobadoPor && (
                          <div className="text-[11px] text-emerald-400/80 flex items-center gap-1 pt-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span>Aprobado por {shift.aprobadoPor}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Monto y Estado */}
                    <div className="flex md:flex-col items-center md:items-end justify-between gap-3 pt-3 md:pt-0 border-t md:border-t-0 border-white/10 shrink-0">
                      <div className="text-right">
                        <div className="text-lg sm:text-xl font-black text-white tracking-tight">
                          {formatCurrency(shift.monto)}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {shift.status === ShiftStatus.APROBADO && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            Aprobado
                          </span>
                        )}

                        {shift.status === ShiftStatus.PENDIENTE && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-bold">
                            <Clock className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                            En Revisión
                          </span>
                        )}

                        {shift.status === ShiftStatus.RECHAZADO && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-bold">
                            <XCircle className="w-3.5 h-3.5 text-red-400" />
                            Desaprobado
                          </span>
                        )}

                        {/* Botón borrar solo si está pendiente */}
                        {shift.status === ShiftStatus.PENDIENTE && (
                          <button
                            onClick={() => handleDeleteShift(shift.id)}
                            title="Eliminar jornada pendiente"
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ======================================================== */}
        {/* SECCIÓN: JORNADAS PREVIAS (HISTORIAL)                    */}
        {/* ======================================================== */}
        <div className="bg-white/5 border border-white/10 rounded-3xl p-6 backdrop-blur-md space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-brand-yellow/15 border border-brand-yellow/40 flex items-center justify-center text-brand-yellow shrink-0">
                <FolderArchive className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                  <span>Jornadas Previas (Historial)</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-neutral-300 font-semibold uppercase">
                    Meses Cerrados
                  </span>
                </h3>
                <p className="text-xs text-neutral-400">
                  Archivo histórico de tus órdenes de servicio (OS) y facturas de meses anteriores.
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-black/40 border border-white/10 text-center space-y-2">
            <p className="text-xs text-neutral-300">
              📌 El nuevo circuito de Órdenes de Servicio (OS) y Facturación comenzó en <strong>Noviembre de 2026</strong>.
            </p>
            <p className="text-[11px] text-neutral-400">
              A medida que transcurran los meses, cada período cerrado se archivará aquí automáticamente organizado por mes con su <strong>N° OS</strong>, <strong>Factura</strong> y detalle de liquidación.
            </p>
          </div>
        </div>

        {/* Guía Oficial: Circuito de Aprobación de Jornadas / OS */}
        <div className="bg-gradient-to-br from-[#09132c]/95 via-[#0c1836]/90 to-[#070e20]/95 border border-brand-yellow/30 rounded-3xl p-5 sm:p-6 backdrop-blur-md relative overflow-hidden shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-2xl bg-brand-yellow/15 border border-brand-yellow/40 flex items-center justify-center text-brand-yellow shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-white tracking-wide flex items-center gap-2">
                  <span>Circuito de Aprobación de Jornadas Extras / OS</span>
                  <span className="text-[10px] font-mono text-brand-yellow bg-brand-yellow/10 border border-brand-yellow/30 px-2 py-0.5 rounded-full uppercase tracking-wider font-bold">
                    Oficial
                  </span>
                </h3>
                <p className="text-xs text-neutral-400">
                  Flujo de auditoría, revisión administrativa y facturación mensual de extras
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-yellow/10 border border-brand-yellow/30 text-xs font-semibold text-brand-yellow w-fit">
              <span>👑 Rol Administrador:</span>
              <span className="text-white font-bold">Florencia</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-4">
            {/* Etapa 1: Revisión y Aprobación */}
            <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-2 hover:border-brand-yellow/30 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-mono tracking-widest text-brand-yellow bg-brand-yellow/15 px-2 py-0.5 rounded-full font-bold">
                  AUDITORÍA
                </span>
                <Clock className="w-4 h-4 text-brand-yellow" />
              </div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                Revisión y Aprobación
              </h4>
              <p className="text-xs text-neutral-300 leading-relaxed">
                El usuario quedará a la espera de la revisión y aprobación de <strong className="text-brand-yellow font-semibold">Florencia</strong> (quien tendrá Rol de Administrador).
              </p>
            </div>

            {/* Etapa 2: Estado Pendiente */}
            <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-2 hover:border-amber-500/30 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-mono tracking-widest text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-full font-bold">
                  ESTADO EN ESPERA
                </span>
                <AlertCircle className="w-4 h-4 text-amber-400" />
              </div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                Modo Pendiente
              </h4>
              <p className="text-xs text-neutral-300 leading-relaxed">
                El usuario visualizará el estado de su OS en modo <strong className="text-amber-300 font-semibold">PENDIENTE</strong>, hasta que Florencia la apruebe y quede en estado <strong className="text-emerald-400 font-semibold">APROBADA</strong>.
              </p>
            </div>

            {/* Etapa 3: Emisión de Factura */}
            <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-2 hover:border-emerald-500/30 transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-mono tracking-widest text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-full font-bold">
                  FACTURACIÓN
                </span>
                <Receipt className="w-4 h-4 text-emerald-400" />
              </div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                Emisión de Factura
              </h4>
              <p className="text-xs text-neutral-300 leading-relaxed">
                Cuando el Usuario vea su OS en estado <strong className="text-emerald-400 font-semibold">APROBADA</strong> podrá generar la Factura.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* MODAL DE CARGA DE JORNADA(S) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[#0b1329] border border-white/15 rounded-3xl p-5 sm:p-7 max-w-2xl w-full max-h-[92vh] overflow-y-auto relative shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-brand-yellow/10 border border-brand-yellow/30 text-brand-yellow">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">
                    {formItems.length > 1
                      ? `Cargar Solicitud (${formItems.length} Jornadas)`
                      : "Cargar Jornada Extra"}
                  </h2>
                  <p className="text-xs text-neutral-400">{sectorInfo.label}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Aviso de Circuito */}
            <div className="p-3.5 rounded-2xl bg-brand-yellow/10 border border-brand-yellow/30 text-xs text-neutral-300 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-brand-yellow">
                <Info className="w-4 h-4 text-brand-yellow" />
                <span>Circuito de Aprobación y N° OS:</span>
              </div>
              <p className="text-[11px] text-neutral-300 leading-relaxed">
                Esta solicitud se asociará a tu <strong>Orden de Servicio (N° OS)</strong> mensual. Quedará en estado <strong>PENDIENTE</strong> a la espera de la revisión y aprobación de <strong>Florencia</strong> (Administradora). Una vez <strong>APROBADA</strong> podrás generar la factura.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Selector de modalidad de evidencia (aparece al cargar 2 o más jornadas) */}
              {formItems.length > 1 && (
                <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-neutral-300 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-brand-yellow" />
                    <span>¿Cómo vas a subir la evidencia para estas {formItems.length} jornadas?</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleSwitchEvidenceMode("SHARED")}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        evidenceMode === "SHARED"
                          ? "bg-brand-yellow/15 border-brand-yellow/60 text-white shadow-sm"
                          : "bg-black/30 border-white/10 text-neutral-400 hover:border-white/25 hover:text-neutral-200"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span
                          className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            evidenceMode === "SHARED" ? "border-brand-yellow" : "border-neutral-500"
                          }`}
                        >
                          {evidenceMode === "SHARED" && (
                            <span className="w-1.5 h-1.5 rounded-full bg-brand-yellow" />
                          )}
                        </span>
                        <span>Misma evidencia para todas</span>
                      </div>
                      <p className="text-[10px] text-neutral-400 mt-1 pl-5 leading-snug">
                        Subís 1 sola captura o presupuesto que cubre todas las fechas.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSwitchEvidenceMode("INDIVIDUAL")}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        evidenceMode === "INDIVIDUAL"
                          ? "bg-brand-yellow/15 border-brand-yellow/60 text-white shadow-sm"
                          : "bg-black/30 border-white/10 text-neutral-400 hover:border-white/25 hover:text-neutral-200"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span
                          className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            evidenceMode === "INDIVIDUAL" ? "border-brand-yellow" : "border-neutral-500"
                          }`}
                        >
                          {evidenceMode === "INDIVIDUAL" && (
                            <span className="w-1.5 h-1.5 rounded-full bg-brand-yellow" />
                          )}
                        </span>
                        <span>Evidencia distinta por jornada</span>
                      </div>
                      <p className="text-[10px] text-neutral-400 mt-1 pl-5 leading-snug">
                        Adjuntás un archivo diferente dentro de cada jornada.
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* Lista de jornadas en la solicitud */}
              <div className="space-y-4">
                {formItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className={
                      formItems.length > 1
                        ? "p-4 rounded-2xl bg-black/35 border border-white/10 space-y-3.5 relative"
                        : "space-y-4"
                    }
                  >
                    {formItems.length > 1 && (
                      <div className="flex items-center justify-between pb-2 border-b border-white/10">
                        <span className="inline-flex items-center gap-2 text-xs font-black text-brand-yellow uppercase tracking-wider">
                          <span className="w-5 h-5 rounded-full bg-brand-yellow/15 border border-brand-yellow/40 flex items-center justify-center text-[10px] font-mono">
                            {idx + 1}
                          </span>
                          <span>Jornada #{idx + 1}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveDraftItem(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/25 text-[11px] font-bold transition-colors"
                          title="Quitar esta jornada"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Quitar</span>
                        </button>
                      </div>
                    )}

                    {/* Motivo (Menú Desplegable) */}
                    <div>
                      <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1.5">
                        Motivo de la Jornada
                      </label>
                      <div className="relative">
                        <select
                          value={item.motivo}
                          onChange={(e) => {
                            const val = e.target.value;
                            const nextTipo =
                              val === "SHOW EN VIVO 1PDR"
                                ? ShiftType.UPDR
                                : MOTIVOS_LIST.find((m) => m.id === val)?.tipo || ShiftType.UPDR;
                            updateDraftItem(item.id, { motivo: val, tipo: nextTipo });
                          }}
                          className="w-full bg-black/40 border border-white/15 rounded-xl px-4 py-2.5 pr-10 text-white text-sm font-semibold focus:outline-none focus:border-brand-yellow appearance-none cursor-pointer"
                          required
                        >
                          {MOTIVOS_LIST.map((m) => (
                            <option key={m.id} value={m.id} className="bg-[#0b1329] text-white py-1">
                              {m.label}
                            </option>
                          ))}
                        </select>
                        <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-neutral-400">
                          <ChevronDown className="w-4 h-4" />
                        </div>
                      </div>
                    </div>

                    {/* Campo VENUE para SHOW EN VIVO 1PDR */}
                    {item.motivo === "SHOW EN VIVO 1PDR" && (
                      <div className="p-3.5 rounded-2xl bg-brand-yellow/10 border border-brand-yellow/40 space-y-2 animate-in fade-in duration-200">
                        <div className="flex items-center justify-between">
                          <label className="block text-xs uppercase tracking-wider font-bold text-brand-yellow flex items-center gap-1.5">
                            <span>📍</span>
                            <span>VENUE</span>
                          </label>
                          <span className="text-[10px] font-mono font-bold text-brand-yellow bg-brand-yellow/15 border border-brand-yellow/30 px-2 py-0.5 rounded-full uppercase tracking-wider">
                            Obligatorio
                          </span>
                        </div>
                        <input
                          type="text"
                          placeholder="Escribí dónde fue el show (ej: Movistar Arena, Jesús María, etc.)"
                          value={item.venue}
                          onChange={(e) => updateDraftItem(item.id, { venue: e.target.value })}
                          className="w-full bg-black/60 border border-brand-yellow/60 rounded-xl px-4 py-2.5 text-white text-sm font-semibold focus:outline-none focus:border-brand-yellow placeholder:text-neutral-400"
                          required
                        />
                        <p className="text-[11px] text-neutral-300">
                          Indicá el recinto, estadio, festival o localidad donde se realizó la prestación.
                        </p>
                      </div>
                    )}

                    {/* Fecha y Monto en 2 columnas en desktop */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1.5">
                          Fecha de prestación
                        </label>
                        <input
                          type="date"
                          value={item.fecha}
                          min="2026-11-01"
                          onChange={(e) => updateDraftItem(item.id, { fecha: e.target.value })}
                          className="w-full bg-black/40 border border-white/15 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-brand-yellow"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1.5">
                          Monto a Facturar ($)
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400 font-bold">
                            $
                          </div>
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="Ingresá el monto"
                            value={item.monto}
                            onChange={(e) => handleItemMontoChange(item.id, e)}
                            className="w-full bg-black/40 border border-white/15 rounded-xl pl-8 pr-4 py-2.5 text-white text-sm font-semibold focus:outline-none focus:border-brand-yellow placeholder:text-neutral-500"
                            required
                          />
                        </div>
                      </div>
                    </div>
                    {idx === 0 && formItems.length === 1 && (
                      <p className="text-[11px] text-neutral-400 -mt-2">
                        Habilitado para registrar a partir del 1 de Noviembre de 2026.
                      </p>
                    )}

                    {/* Tarea Realizada */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300">
                          Tarea Realizada
                        </label>
                        <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-full uppercase tracking-wider">
                          Obligatorio
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Describí la tarea realizada, horario especial, etc."
                        value={item.descripcion}
                        onChange={(e) => updateDraftItem(item.id, { descripcion: e.target.value })}
                        className="w-full bg-black/40 border border-white/15 rounded-xl px-4 py-2 text-white text-xs focus:outline-none focus:border-brand-yellow placeholder:text-neutral-500"
                        required
                      />
                    </div>

                    {/* Evidencia individual (solo cuando hay 2+ jornadas y eligió evidencia diferente por jornada) */}
                    {formItems.length > 1 && evidenceMode === "INDIVIDUAL" && (
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300">
                            Evidencia · Jornada #{idx + 1}
                          </label>
                          <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-full uppercase tracking-wider">
                            Obligatorio
                          </span>
                        </div>

                        {!item.comprobanteUrl ? (
                          <label
                            className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-dashed transition-all cursor-pointer ${
                              item.uploadingEvidence
                                ? "border-brand-yellow/50 bg-brand-yellow/5 cursor-wait"
                                : "border-amber-500/40 bg-amber-500/5 hover:border-brand-yellow/60 hover:bg-white/5"
                            }`}
                          >
                            <input
                              type="file"
                              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                              onChange={(e) => handleItemEvidenceUpload(item.id, e)}
                              disabled={item.uploadingEvidence}
                              className="hidden"
                            />
                            {item.uploadingEvidence ? (
                              <>
                                <Loader2 className="w-4 h-4 text-brand-yellow animate-spin" />
                                <span className="text-xs font-semibold text-brand-yellow">
                                  Subiendo archivo...
                                </span>
                              </>
                            ) : (
                              <>
                                <Upload className="w-4 h-4 text-neutral-300" />
                                <span className="text-xs font-semibold text-white">
                                  Adjuntar evidencia para Jornada #{idx + 1}
                                </span>
                                <span className="text-[10px] text-neutral-500">
                                  JPG, PNG, WEBP, PDF o documentos (máx. 10 MB)
                                </span>
                              </>
                            )}
                          </label>
                        ) : (
                          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2 min-w-0">
                              <Paperclip className="w-4 h-4 text-emerald-400 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-emerald-300 truncate">
                                  {item.comprobanteName || "Archivo adjunto"}
                                </div>
                                <a
                                  href={item.comprobanteUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] text-cyan-300 hover:underline inline-flex items-center gap-1"
                                >
                                  <span>Ver archivo subido</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateDraftItem(item.id, { comprobanteUrl: "", comprobanteName: "" })
                              }
                              className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[11px] font-bold shrink-0"
                            >
                              Quitar
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Botón para agregar otra jornada en la misma solicitud */}
              {formItems.length < 31 && (
                <button
                  type="button"
                  onClick={handleAddDraftItem}
                  className="w-full py-2.5 px-4 rounded-xl border border-dashed border-brand-yellow/45 bg-brand-yellow/5 hover:bg-brand-yellow/15 text-brand-yellow text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Agregar otra jornada a esta solicitud</span>
                </button>
              )}

              {/* Evidencia compartida (cuando hay 1 jornada o cuando eligió misma evidencia para todas) */}
              {(formItems.length === 1 || evidenceMode === "SHARED") && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300">
                      {formItems.length > 1
                        ? `Evidencia Compartida (${formItems.length} jornadas)`
                        : "Evidencia / Presupuesto o Captura de Aprobación"}
                    </label>
                    <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-full uppercase tracking-wider">
                      Obligatorio
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-400 mb-2 leading-relaxed">
                    {formItems.length > 1
                      ? `Adjuntá una foto, PDF o captura de WhatsApp donde se vea el presupuesto aprobado por un responsable. Esta misma evidencia se vinculará a las ${formItems.length} jornadas.`
                      : "Adjuntá una foto, PDF o captura de WhatsApp donde se vea el presupuesto aprobado por un responsable. El monto ingresado arriba debe coincidir con el de la evidencia."}
                  </p>

                  {!sharedComprobanteUrl ? (
                    <label
                      className={`flex flex-col items-center justify-center gap-2 p-4 rounded-xl border border-dashed transition-all cursor-pointer ${
                        uploadingSharedEvidence
                          ? "border-brand-yellow/50 bg-brand-yellow/5 cursor-wait"
                          : "border-amber-500/40 bg-amber-500/5 hover:border-brand-yellow/60 hover:bg-white/5"
                      }`}
                    >
                      <input
                        type="file"
                        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                        onChange={handleSharedEvidenceUpload}
                        disabled={uploadingSharedEvidence}
                        className="hidden"
                      />
                      {uploadingSharedEvidence ? (
                        <>
                          <Loader2 className="w-5 h-5 text-brand-yellow animate-spin" />
                          <span className="text-xs font-semibold text-brand-yellow">
                            Subiendo archivo...
                          </span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-5 h-5 text-neutral-300" />
                          <span className="text-xs font-semibold text-white">
                            Tocá para adjuntar foto, PDF o archivo
                          </span>
                          <span className="text-[10px] text-neutral-500">
                            JPG, PNG, WEBP, PDF o documentos (máx. 10 MB)
                          </span>
                        </>
                      )}
                    </label>
                  ) : (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Paperclip className="w-4 h-4 text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-emerald-300 truncate">
                            {sharedComprobanteName || "Archivo adjunto"}
                          </div>
                          <a
                            href={sharedComprobanteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] text-cyan-300 hover:underline inline-flex items-center gap-1"
                          >
                            <span>Ver archivo subido</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSharedComprobanteUrl("");
                          setSharedComprobanteName("");
                        }}
                        className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[11px] font-bold shrink-0"
                      >
                        Quitar
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Resumen total cuando hay 2 o más jornadas */}
              {formItems.length > 1 && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-emerald-300">
                      Resumen: {formItems.length} jornadas en esta solicitud
                    </div>
                    <div className="text-[11px] text-neutral-400">
                      Cada jornada se registrará con su fecha por separado para revisión y planilla.
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider text-neutral-400 font-bold">
                      Total Estimado
                    </div>
                    <div className="text-lg font-black text-white font-mono">
                      {formatCurrency(totalDraftMonto)}
                    </div>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || isAnyEvidenceUploading}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-brand-yellow to-yellow-500 text-black font-bold text-sm transition-all hover:scale-[1.02] active:scale-95 disabled:opacity-50"
                >
                  {submitting
                    ? "Cargando..."
                    : isAnyEvidenceUploading
                    ? "Subiendo evidencia..."
                    : formItems.length > 1
                    ? `Confirmar y Enviar (${formItems.length} jornadas)`
                    : "Confirmar y Enviar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
