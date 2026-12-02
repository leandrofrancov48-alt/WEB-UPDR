"use client";

import { useState, useTransition, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  Filter,
  Download,
  UserPlus,
  Users,
  Search,
  DollarSign,
  Briefcase,
  AlertCircle,
  AlertOctagon,
  FileSpreadsheet,
  Settings,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  CheckSquare,
  Square,
  SlidersHorizontal,
  ExternalLink,
  Edit2,
  UserCheck,
  UserX,
  Phone,
  Mail,
  Layers,
  FileText,
  Sparkles,
  Hash,
  BadgeCheck,
  FolderArchive,
  Receipt,
  Trash2,
  X,
  RefreshCw,
  Paperclip,
  Eye,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { StaffSector, StaffRole, ShiftType, ShiftStatus } from "@prisma/client";
import {
  getAdminShiftsOverview,
  getAdminJornadasPrevias,
  reviewStaffShift,
  batchReviewStaffShifts,
  adminDeleteStaffShift,
  adminDeleteStaffSolicitud,
  adminDeleteAllStaffShifts,
  getStaffMembers,
  createStaffMember,
  updateStaffMember,
  toggleStaffMemberActive,
  deleteStaffMember,
  getStaffRates,
  updateStaffRate,
  syncAdminGoogleSheets,
} from "@/lib/actions/staffActions";
import * as XLSX from "xlsx";

const SECTORS: Array<{ value: StaffSector; label: string; icon: string }> = [
  { value: StaffSector.VIDEO, label: "Técnica de Video", icon: "📹" },
  { value: StaffSector.SONIDO, label: "Técnica de Sonido", icon: "🎧" },
  { value: StaffSector.PRODUCCION, label: "Producción", icon: "🎬" },
  { value: StaffSector.ILUMINACION, label: "Iluminación", icon: "💡" },
  { value: StaffSector.STAGE, label: "Stage / Plomos", icon: "🎸" },
  { value: StaffSector.OTRO, label: "Otro Sector", icon: "⚡" },
];

const TIPO_LABELS: Record<ShiftType, string> = {
  UPDR: "UPDR",
  TXLM: "TXLM",
  LA_BANDURRIA: "LA BANDURRIA",
  UPDF: "UPDF",
};

const TIPO_CONFIG: Record<
  ShiftType,
  { label: string; icon: string; badge: string; pill: string; border: string; bg: string }
> = {
  UPDR: {
    label: "UPDR",
    icon: "📺",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
    pill: "text-emerald-400 bg-emerald-500/10",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/5",
  },
  TXLM: {
    label: "TXLM",
    icon: "🎬",
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/40",
    pill: "text-cyan-400 bg-cyan-500/10",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/5",
  },
  LA_BANDURRIA: {
    label: "LA BANDURRIA",
    icon: "🎸",
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    pill: "text-amber-400 bg-amber-500/10",
    border: "border-amber-500/30",
    bg: "bg-amber-500/5",
  },
  UPDF: {
    label: "UPDF",
    icon: "⚡",
    badge: "bg-purple-500/15 text-purple-300 border-purple-500/40",
    pill: "text-purple-400 bg-purple-500/10",
    border: "border-purple-500/30",
    bg: "bg-purple-500/5",
  },
};

function formatDateDDMMYYYY(date: string | Date | null | undefined): string {
  if (!date) return "-";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "-";
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

function formatFullNameUpper(apellido?: string | null, nombre?: string | null): string {
  return `${(apellido || "").trim()} ${(nombre || "").trim()}`.trim().toUpperCase();
}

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
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function isPdfUrl(url?: string | null): boolean {
  if (!url) return false;
  const clean = url.split("?")[0].toLowerCase();
  return clean.endsWith(".pdf") || clean.includes("/pdf/");
}

function isOfficeOrRawDocUrl(url?: string | null): boolean {
  if (!url) return false;
  const clean = url.split("?")[0].toLowerCase();
  if (isPdfUrl(clean)) return false;
  return (
    clean.endsWith(".doc") ||
    clean.endsWith(".docx") ||
    clean.endsWith(".xls") ||
    clean.endsWith(".xlsx") ||
    clean.includes("/raw/upload/")
  );
}

type AdminJornadasClientProps = {
  initialOverview: Awaited<ReturnType<typeof getAdminShiftsOverview>>;
  initialMembers: Awaited<ReturnType<typeof getStaffMembers>>;
  initialRates: Awaited<ReturnType<typeof getStaffRates>>;
  initialJornadasPrevias?: Awaited<ReturnType<typeof getAdminJornadasPrevias>>;
  isSuperAdmin?: boolean;
  initialYear?: number;
};

export default function AdminJornadasClient({
  initialOverview,
  initialMembers,
  initialRates,
  initialJornadasPrevias,
  isSuperAdmin = true,
  initialYear,
}: AdminJornadasClientProps) {
  const defaultYear = initialYear ?? Math.max(2026, new Date().getFullYear());
  const availableYears = useMemo(
    () => Array.from(new Set([2026, 2027, 2028, defaultYear])).sort((a, b) => a - b),
    [defaultYear]
  );

  const [activeTab, setActiveTab] = useState<"APROBACIONES" | "PREVIAS" | "STAFF" | "TARIFAS">("APROBACIONES");
  const [isPending, startTransition] = useTransition();

  // Estados de datos
  const [shiftsData, setShiftsData] = useState(initialOverview);
  const [members, setMembers] = useState(initialMembers);
  const [rates, setRates] = useState(initialRates);
  const [jornadasPrevias, setJornadasPrevias] = useState(initialJornadasPrevias || []);
  const [expandedPreviasMeses, setExpandedPreviasMeses] = useState<string[]>(() => {
    return initialJornadasPrevias && initialJornadasPrevias.length > 0 ? [initialJornadasPrevias[0].key] : [];
  });
  const [expandedPreviasUserIds, setExpandedPreviasUserIds] = useState<string[]>([]);
  const [previasSearchQuery, setPreviasSearchQuery] = useState("");
  const [previasFilterStatus, setPreviasFilterStatus] = useState<
    "TODOS" | ShiftStatus | "ARCHIVADO_2M"
  >("TODOS");

  const filteredJornadasPrevias = useMemo(() => {
    const q = previasSearchQuery
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();

    return jornadasPrevias
      .filter((mg) => {
        if (previasFilterStatus === "ARCHIVADO_2M" && !mg.isArchivedByAge) return false;
        return true;
      })
      .map((mg) => {
        const filteredUsers = mg.usuarios
          .map((u) => {
            const matchingShifts = u.shifts.filter((s) => {
              if (previasFilterStatus === ShiftStatus.APROBADO && s.status !== ShiftStatus.APROBADO) {
                return false;
              }
              if (previasFilterStatus === ShiftStatus.RECHAZADO && s.status !== ShiftStatus.RECHAZADO) {
                return false;
              }
              if (!q) return true;
              const haystack = [
                u.nombre,
                u.apellido,
                `${u.nombre} ${u.apellido}`,
                `${u.apellido} ${u.nombre}`,
                u.email,
                u.dniCuit,
                s.titulo,
                s.descripcion,
                (s as any).numeroOS,
                s.aprobadoPor,
                s.motivoRechazo,
              ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "");
              return haystack.includes(q);
            });

            if (matchingShifts.length === 0) return null;

            const totalAprobado = matchingShifts
              .filter((s) => s.status === ShiftStatus.APROBADO)
              .reduce((acc, s) => acc + s.monto, 0);
            const totalRechazado = matchingShifts
              .filter((s) => s.status === ShiftStatus.RECHAZADO)
              .reduce((acc, s) => acc + s.monto, 0);
            const totalPendiente = matchingShifts
              .filter((s) => s.status === ShiftStatus.PENDIENTE)
              .reduce((acc, s) => acc + s.monto, 0);

            return {
              ...u,
              shifts: matchingShifts,
              cantJornadas: matchingShifts.length,
              aprobadasCount: matchingShifts.filter((s) => s.status === ShiftStatus.APROBADO).length,
              rechazadasCount: matchingShifts.filter((s) => s.status === ShiftStatus.RECHAZADO).length,
              pendientesCount: matchingShifts.filter((s) => s.status === ShiftStatus.PENDIENTE).length,
              totalAprobado,
              totalRechazado,
              totalPendiente,
              totalMonto: totalAprobado + totalRechazado + totalPendiente,
            };
          })
          .filter((u): u is NonNullable<typeof u> => u !== null);

        if (filteredUsers.length === 0) return null;

        return {
          ...mg,
          usuarios: filteredUsers,
          totalJornadas: filteredUsers.reduce((acc, u) => acc + u.cantJornadas, 0),
          aprobadasCount: filteredUsers.reduce((acc, u) => acc + u.aprobadasCount, 0),
          rechazadasCount: filteredUsers.reduce((acc, u) => acc + u.rechazadasCount, 0),
          pendientesCount: filteredUsers.reduce((acc, u) => acc + u.pendientesCount, 0),
          totalAprobado: filteredUsers.reduce((acc, u) => acc + u.totalAprobado, 0),
          totalRechazado: filteredUsers.reduce((acc, u) => acc + u.totalRechazado, 0),
          totalPendiente: filteredUsers.reduce((acc, u) => acc + u.totalPendiente, 0),
          totalMonto: filteredUsers.reduce((acc, u) => acc + u.totalMonto, 0),
        };
      })
      .filter((mg): mg is NonNullable<typeof mg> => mg !== null);
  }, [jornadasPrevias, previasSearchQuery, previasFilterStatus]);

  const previasSummary = useMemo(() => {
    return jornadasPrevias.reduce(
      (acc, mg) => {
        acc.totalAprobado += mg.totalAprobado;
        acc.totalRechazado += mg.totalRechazado;
        acc.totalPendiente += mg.totalPendiente;
        acc.totalJornadas += mg.totalJornadas;
        acc.aprobadasCount += mg.aprobadasCount;
        acc.rechazadasCount += mg.rechazadasCount;
        acc.pendientesCount += mg.pendientesCount;
        return acc;
      },
      {
        totalAprobado: 0,
        totalRechazado: 0,
        totalPendiente: 0,
        totalJornadas: 0,
        aprobadasCount: 0,
        rechazadasCount: 0,
        pendientesCount: 0,
      }
    );
  }, [jornadasPrevias]);

  // Filtros de jornadas (por defecto muestra todo el período del año actual: Período 2026, 2027, etc.)
  const [filterSector, setFilterSector] = useState<StaffSector | "TODOS">("TODOS");
  const [filterStatus, setFilterStatus] = useState<ShiftStatus | "TODOS">("TODOS");
  const [filterTipo, setFilterTipo] = useState<ShiftType | "TODOS">("TODOS");
  const [filterMemberId, setFilterMemberId] = useState<string>("TODOS");
  const [filterMonth, setFilterMonth] = useState<number | "TODOS">("TODOS");
  const [filterYear, setFilterYear] = useState<number>(defaultYear);
  const [searchQuery, setSearchQuery] = useState("");

  // Modo de visualización: Solicitudes Separadas (Individuales) vs Tabla vs Consolidada por Persona
  const [viewMode, setViewMode] = useState<"INDIVIDUAL" | "TABLA" | "CONSOLIDADA">("INDIVIDUAL");
  const [expandedSolicitudIds, setExpandedSolicitudIds] = useState<string[]>([]);

  // Selección múltiple para aprobación en lote
  const [selectedShiftIds, setSelectedShiftIds] = useState<string[]>([]);

  // Modal para Desaprobar / Rechazar con motivo (puede ser 1 o varias jornadas)
  const [rejectingShiftIds, setRejectingShiftIds] = useState<string[]>([]);
  const [rejectReason, setRejectReason] = useState("");

  // Modal para Nuevo Miembro de Staff
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [newMemberNombre, setNewMemberNombre] = useState("");
  const [newMemberApellido, setNewMemberApellido] = useState("");
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newMemberTelefono, setNewMemberTelefono] = useState("");
  const [newMemberSector, setNewMemberSector] = useState<StaffSector>(StaffSector.SONIDO);
  const [newMemberRol, setNewMemberRol] = useState<StaffRole>(StaffRole.STAFF);
  const [newMemberCuit, setNewMemberCuit] = useState("");
  const [newMemberCbu, setNewMemberCbu] = useState("");
  const [memberFormError, setMemberFormError] = useState<string | null>(null);
  const [savingMember, setSavingMember] = useState(false);

  // Modal para Exportar por Mes a Excel
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportMonth, setExportMonth] = useState<number | "TODOS">("TODOS");
  const [exportYear, setExportYear] = useState<number>(defaultYear);
  const [exportSector, setExportSector] = useState<StaffSector | "TODOS">("TODOS");
  const [exportStatus, setExportStatus] = useState<ShiftStatus | "TODOS">("TODOS");
  const [isExporting, setIsExporting] = useState(false);

  // Modal para Borrar Todas las Solicitudes
  const [isDeleteAllShiftsModalOpen, setIsDeleteAllShiftsModalOpen] = useState(false);
  const [deleteAllShiftsScope, setDeleteAllShiftsScope] = useState<"ALL" | "PENDING">("ALL");
  const [isDeletingAllShifts, setIsDeletingAllShifts] = useState(false);

  // Modal para Previsualizar Evidencias (Fotos / PDFs / Presupuestos) in situ
  const [previewEvidence, setPreviewEvidence] = useState<{
    url: string;
    titulo?: string | null;
    tecnico?: string | null;
    sector?: string | null;
    fecha?: string | Date | null;
    monto?: number | null;
    numeroOS?: string | null;
    descripcion?: string | null;
    allEvidences?: Array<{
      shiftId?: string;
      url: string;
      titulo?: string | null;
      fecha?: string | Date | null;
      monto?: number | null;
      numeroOS?: string | null;
      descripcion?: string | null;
    }>;
    currentIndex?: number;
  } | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [isRotated, setIsRotated] = useState(0);

  const handleOpenEvidence = (data: {
    url: string;
    titulo?: string | null;
    tecnico?: string | null;
    sector?: string | null;
    fecha?: string | Date | null;
    monto?: number | null;
    numeroOS?: string | null;
    descripcion?: string | null;
    allEvidences?: Array<{
      shiftId?: string;
      url: string;
      titulo?: string | null;
      fecha?: string | Date | null;
      monto?: number | null;
      numeroOS?: string | null;
      descripcion?: string | null;
    }>;
    currentIndex?: number;
  }) => {
    setZoomLevel(1);
    setIsRotated(0);
    setPreviewEvidence(data);
  };

  const handlePrevEvidence = () => {
    if (!previewEvidence || !previewEvidence.allEvidences || previewEvidence.currentIndex === undefined) return;
    const newIdx = previewEvidence.currentIndex - 1;
    if (newIdx >= 0) {
      const item = previewEvidence.allEvidences[newIdx];
      setZoomLevel(1);
      setIsRotated(0);
      setPreviewEvidence({
        ...previewEvidence,
        url: item.url,
        titulo: item.titulo,
        fecha: item.fecha,
        monto: item.monto,
        numeroOS: item.numeroOS,
        descripcion: item.descripcion,
        currentIndex: newIdx,
      });
    }
  };

  const handleNextEvidence = () => {
    if (!previewEvidence || !previewEvidence.allEvidences || previewEvidence.currentIndex === undefined) return;
    const newIdx = previewEvidence.currentIndex + 1;
    if (newIdx < previewEvidence.allEvidences.length) {
      const item = previewEvidence.allEvidences[newIdx];
      setZoomLevel(1);
      setIsRotated(0);
      setPreviewEvidence({
        ...previewEvidence,
        url: item.url,
        titulo: item.titulo,
        fecha: item.fecha,
        monto: item.monto,
        numeroOS: item.numeroOS,
        descripcion: item.descripcion,
        currentIndex: newIdx,
      });
    }
  };

  useEffect(() => {
    if (!previewEvidence) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewEvidence(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [previewEvidence]);

  // Buscador y filtros de Miembros de Staff
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [memberFilterSector, setMemberFilterSector] = useState<StaffSector | "TODOS">("TODOS");
  const [memberFilterStatus, setMemberFilterStatus] = useState<"TODOS" | "ACTIVO" | "BLOQUEADO">("TODOS");

  const filteredMembers = useMemo(() => {
    const q = memberSearchQuery
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();

    return members.filter((m) => {
      if (memberFilterSector !== "TODOS" && m.sector !== memberFilterSector) {
        return false;
      }
      if (memberFilterStatus === "ACTIVO" && !m.activo) return false;
      if (memberFilterStatus === "BLOQUEADO" && m.activo) return false;

      if (!q) return true;

      const targetText = [
        m.nombre,
        m.apellido,
        `${m.nombre} ${m.apellido}`,
        `${m.apellido} ${m.nombre}`,
        m.email,
        m.cuitCuil,
        m.telefono,
        m.cbuAlias,
        m.user?.username,
        m.user?.nombre,
        m.user?.apellido,
        (m.user as any)?.dni,
        (m.user as any)?.celular,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");

      return targetText.includes(q);
    });
  }, [members, memberSearchQuery, memberFilterSector, memberFilterStatus]);

  // Agrupar jornadas por persona para la vista "1 Solicitud por Usuario por Mes"
  const solicitudesMensuales = useMemo(() => {
    const map = new Map<string, {
      staffMemberId: string;
      nombre: string;
      apellido: string;
      email: string;
      dniCuit: string;
      telefono: string;
      sector: StaffSector;
      cbuAlias: string | null;
      shifts: typeof shiftsData.shifts;
      totalMonto: number;
      totalAprobado: number;
      totalPendiente: number;
      cantJornadas: number;
      status: ShiftStatus;
      numerosOS: string[];
      facturas: string[];
    }>();

    for (const s of shiftsData.shifts) {
      const mem = s.staffMember;
      const dniCuit = mem.cuitCuil || (mem as any).user?.dni || "-";
      const telefono = (mem as any).telefono || (mem as any).user?.celular || "-";

      const existing = map.get(mem.id);
      if (!existing) {
        map.set(mem.id, {
          staffMemberId: mem.id,
          nombre: mem.nombre,
          apellido: mem.apellido,
          email: mem.email,
          dniCuit,
          telefono,
          sector: mem.sector,
          cbuAlias: mem.cbuAlias || null,
          shifts: [s],
          totalMonto: s.monto,
          totalAprobado: s.status === ShiftStatus.APROBADO ? s.monto : 0,
          totalPendiente: s.status === ShiftStatus.PENDIENTE ? s.monto : 0,
          cantJornadas: 1,
          status: s.status,
          numerosOS: (s as any).numeroOS ? [(s as any).numeroOS] : [],
          facturas: s.numeroFactura ? [s.numeroFactura] : [],
        });
      } else {
        existing.shifts.push(s);
        existing.totalMonto += s.monto;
        if (s.status === ShiftStatus.APROBADO) {
          existing.totalAprobado += s.monto;
        } else if (s.status === ShiftStatus.PENDIENTE) {
          existing.totalPendiente += s.monto;
        }
        existing.cantJornadas += 1;
        if ((s as any).numeroOS && !existing.numerosOS.includes((s as any).numeroOS)) {
          existing.numerosOS.push((s as any).numeroOS);
        }
        if (s.numeroFactura && !existing.facturas.includes(s.numeroFactura)) {
          existing.facturas.push(s.numeroFactura);
        }
      }
    }

    for (const sol of map.values()) {
      const hasPending = sol.shifts.some((s) => s.status === ShiftStatus.PENDIENTE);
      const allRejected = sol.shifts.every((s) => s.status === ShiftStatus.RECHAZADO);

      if (hasPending) {
        sol.status = ShiftStatus.PENDIENTE;
      } else if (allRejected) {
        sol.status = ShiftStatus.RECHAZADO;
      } else {
        sol.status = ShiftStatus.APROBADO;
      }
    }

    const list = Array.from(map.values());
    list.sort((a, b) => {
      const osA = a.numerosOS[0] || "ZZZZ";
      const osB = b.numerosOS[0] || "ZZZZ";
      return osA.localeCompare(osB, undefined, { numeric: true });
    });

    for (const sol of list) {
      sol.shifts.sort((a, b) => {
        const osA = (a as any).numeroOS || "ZZZZ";
        const osB = (b as any).numeroOS || "ZZZZ";
        const cmp = osA.localeCompare(osB, undefined, { numeric: true });
        if (cmp !== 0) return cmp;
        return new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
      });
    }

    return list;
  }, [shiftsData.shifts]);

  const sortedDetailedShifts = useMemo(() => {
    return [...shiftsData.shifts].sort((a, b) => {
      const osA = (a as any).numeroOS || "ZZZZ";
      const osB = (b as any).numeroOS || "ZZZZ";
      const cmp = osA.localeCompare(osB, undefined, { numeric: true });
      if (cmp !== 0) return cmp;
      return new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
    });
  }, [shiftsData.shifts]);

  const toggleExpandSolicitud = (id: string) => {
    setExpandedSolicitudIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleExpandAll = () => {
    if (expandedSolicitudIds.length === solicitudesMensuales.length) {
      setExpandedSolicitudIds([]);
    } else {
      setExpandedSolicitudIds(solicitudesMensuales.map((s) => s.staffMemberId));
    }
  };

  // Recargar jornadas aplicando los filtros actuales
  const applyFilters = (overrides?: {
    sector?: StaffSector | "TODOS";
    status?: ShiftStatus | "TODOS";
    tipo?: ShiftType | "TODOS";
    staffMemberId?: string;
    mes?: number | "TODOS";
    anio?: number;
    search?: string;
  }) => {
    startTransition(async () => {
      try {
        const sector = overrides?.sector !== undefined ? overrides.sector : filterSector;
        const status = overrides?.status !== undefined ? overrides.status : filterStatus;
        const tipo = overrides?.tipo !== undefined ? overrides.tipo : filterTipo;
        const staffMemberId = overrides?.staffMemberId !== undefined ? overrides.staffMemberId : filterMemberId;
        const mes = overrides?.mes !== undefined ? overrides.mes : filterMonth;
        const anio = overrides?.anio !== undefined ? overrides.anio : filterYear;
        const search = overrides?.search !== undefined ? overrides.search : searchQuery;

        const [refreshed, refreshedPrevias] = await Promise.all([
          getAdminShiftsOverview({
            sector,
            status,
            tipo,
            staffMemberId,
            mes,
            anio,
            search,
          }),
          getAdminJornadasPrevias(),
        ]);
        setShiftsData(refreshed);
        setJornadasPrevias(refreshedPrevias);
        setSelectedShiftIds([]);
      } catch (err: any) {
        console.error("Error al filtrar:", err);
      }
    });
  };

  // Sincronización silenciosa en segundo plano del panel admin
  const isFetchingAdminRef = useRef(false);

  useEffect(() => {
    let timer: NodeJS.Timeout;

    const fetchSilently = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (
        isFetchingAdminRef.current ||
        rejectingShiftIds.length > 0 ||
        isMemberModalOpen ||
        isExportModalOpen ||
        selectedShiftIds.length > 0 ||
        previewEvidence !== null
      ) {
        return;
      }

      try {
        isFetchingAdminRef.current = true;
        const [refreshed, refreshedPrevias] = await Promise.all([
          getAdminShiftsOverview({
            sector: filterSector,
            status: filterStatus,
            tipo: filterTipo,
            staffMemberId: filterMemberId,
            mes: filterMonth,
            anio: filterYear,
            search: searchQuery,
          }),
          getAdminJornadasPrevias(),
        ]);

        if (refreshed) {
          setShiftsData((prev) => {
            if (JSON.stringify(prev) === JSON.stringify(refreshed)) {
              return prev;
            }
            return refreshed;
          });
        }
        if (refreshedPrevias) {
          setJornadasPrevias((prev) => {
            if (JSON.stringify(prev) === JSON.stringify(refreshedPrevias)) {
              return prev;
            }
            return refreshedPrevias;
          });
        }
      } catch (err) {
        // Fallo silencioso en background
      } finally {
        isFetchingAdminRef.current = false;
      }
    };

    timer = setInterval(fetchSilently, 4000);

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
  }, [
    filterSector,
    filterStatus,
    filterTipo,
    filterMemberId,
    filterMonth,
    filterYear,
    searchQuery,
    rejectingShiftIds.length,
    isMemberModalOpen,
    isExportModalOpen,
    selectedShiftIds.length,
    previewEvidence,
  ]);

  // Acciones sobre una jornada o solicitud
  const handleApprove = async (shiftId: string) => {
    startTransition(async () => {
      try {
        await reviewStaffShift(shiftId, ShiftStatus.APROBADO);
        applyFilters();
      } catch (err: any) {
        alert(err.message || "Error al aprobar");
      }
    });
  };

  const handleApproveSolicitud = async (shiftIds: string[], personName: string) => {
    if (!confirm(`¿Confirmar y aprobar la Solicitud completa de ${personName} (${shiftIds.length} jornadas extras)?`)) return;
    startTransition(async () => {
      try {
        await batchReviewStaffShifts(shiftIds, ShiftStatus.APROBADO);
        applyFilters();
      } catch (err: any) {
        alert(err.message || "Error al aprobar solicitud");
      }
    });
  };

  const handleOpenRejectModal = (shiftIds: string[] | string) => {
    const ids = Array.isArray(shiftIds) ? shiftIds : [shiftIds];
    setRejectingShiftIds(ids);
    setRejectReason("");
  };

  const handleConfirmReject = async () => {
    if (!rejectingShiftIds.length) return;
    startTransition(async () => {
      try {
        await batchReviewStaffShifts(rejectingShiftIds, ShiftStatus.RECHAZADO, rejectReason);
        setRejectingShiftIds([]);
        applyFilters();
      } catch (err: any) {
        alert(err.message || "Error al desaprobar");
      }
    });
  };

  const handleDeleteShift = async (shiftId: string, titulo: string) => {
    if (!confirm(`¿Eliminar la jornada "${titulo}"? Se borrará definitivamente y tampoco la verá el usuario.`)) return;
    startTransition(async () => {
      try {
        await adminDeleteStaffShift(shiftId);
        applyFilters();
      } catch (err: any) {
        alert(err.message || "Error al eliminar jornada");
      }
    });
  };

  const handleDeleteSolicitud = async (shiftIds: string[], personName: string) => {
    if (!confirm(`¿Eliminar la Solicitud completa de ${personName} (${shiftIds.length} jornadas)? Esta acción es definitiva y el usuario tampoco la verá en su panel.`)) return;
    startTransition(async () => {
      try {
        await adminDeleteStaffSolicitud(shiftIds);
        applyFilters();
      } catch (err: any) {
        alert(err.message || "Error al eliminar solicitud");
      }
    });
  };

  // Borrado masivo de todas las solicitudes
  const handleConfirmDeleteAllShifts = async () => {
    setIsDeletingAllShifts(true);
    try {
      const res = await adminDeleteAllStaffShifts({
        status: deleteAllShiftsScope === "PENDING" ? ShiftStatus.PENDIENTE : "TODOS",
      });
      setIsDeleteAllShiftsModalOpen(false);
      applyFilters();
      alert(`Se eliminaron ${res.count} solicitudes de jornadas con éxito.`);
    } catch (err: any) {
      alert(err?.message || "Error al eliminar solicitudes");
    } finally {
      setIsDeletingAllShifts(false);
    }
  };

  // Aprobación masiva
  const handleBatchApprove = async () => {
    if (!selectedShiftIds.length) return;
    if (!confirm(`¿Aprobar las ${selectedShiftIds.length} jornadas seleccionadas?`)) return;

    startTransition(async () => {
      try {
        await batchReviewStaffShifts(selectedShiftIds, ShiftStatus.APROBADO);
        applyFilters();
      } catch (err: any) {
        alert(err.message || "Error en aprobación masiva");
      }
    });
  };

  // Selección de todas las filas pendientes
  const handleToggleSelectAll = () => {
    const pendingIds = shiftsData.shifts
      .filter((s) => s.status === ShiftStatus.PENDIENTE)
      .map((s) => s.id);

    if (selectedShiftIds.length === pendingIds.length && pendingIds.length > 0) {
      setSelectedShiftIds([]);
    } else {
      setSelectedShiftIds(pendingIds);
    }
  };

  const handleToggleShiftSelection = (id: string) => {
    setSelectedShiftIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Exportar a Excel por Mes
  const executeExportToExcel = async () => {
    setIsExporting(true);
    try {
      // Obtenemos los datos exactos del período seleccionado
      const data = await getAdminShiftsOverview({
        mes: exportMonth,
        anio: exportYear,
        sector: exportSector,
        status: exportStatus,
      });

      if (!data.shifts.length) {
        alert("No se encontraron jornadas para el mes y filtros seleccionados.");
        return;
      }

      // 1. Agrupar por persona para la Hoja de Liquidación
      const personaMap = new Map<string, {
        apellidoNombre: string;
        dni: string;
        cuit: string;
        fechaNacimiento: string;
        sector: string;
        email: string;
        telefono: string;
        cbu: string;
        cantJornadas: number;
        totalAprobado: number;
        totalPendiente: number;
        totalGeneral: number;
        numerosOS: string[];
        facturas: string[];
      }>();

      for (const s of data.shifts) {
        const id = s.staffMember.id;
        const mem = s.staffMember;
        const dni = (mem as any).user?.dni || "-";
        const cuit = mem.cuitCuil || "-";
        const fechaNacimiento = formatDateDDMMYYYY((mem as any).user?.birthDate);
        const telefono = (mem as any).telefono || (mem as any).user?.celular || "-";

        const current = personaMap.get(id) || {
          apellidoNombre: formatFullNameUpper(mem.apellido, mem.nombre),
          dni,
          cuit,
          fechaNacimiento,
          sector: SECTORS.find((sec) => sec.value === mem.sector)?.label || mem.sector,
          email: mem.email,
          telefono: telefono,
          cbu: mem.cbuAlias || "-",
          cantJornadas: 0,
          totalAprobado: 0,
          totalPendiente: 0,
          totalGeneral: 0,
          numerosOS: [] as string[],
          facturas: [] as string[],
        };

        current.cantJornadas += 1;
        if (s.status === ShiftStatus.APROBADO) {
          current.totalAprobado += s.monto;
        } else if (s.status === ShiftStatus.PENDIENTE) {
          current.totalPendiente += s.monto;
        }
        current.totalGeneral += s.monto;
        if ((s as any).numeroOS && !current.numerosOS.includes((s as any).numeroOS)) {
          current.numerosOS.push((s as any).numeroOS);
        }
        if (s.numeroFactura && !current.facturas.includes(s.numeroFactura)) {
          current.facturas.push(s.numeroFactura);
        }
        personaMap.set(id, current);
      }

      const rowsResumen = Array.from(personaMap.values()).map((p) => ({
        "APELLIDO Y NOMBRE": p.apellidoNombre,
        "DNI": p.dni,
        "CUIT": p.cuit,
        "Fecha de Nacimiento": p.fechaNacimiento,
        "Teléfono": p.telefono,
        "Email": p.email,
        "Sector": p.sector,
        "N° OS": p.numerosOS.length > 0 ? p.numerosOS.join(", ") : "-",
        "CBU / Alias Transferencia": p.cbu,
        "Cant. Jornadas": p.cantJornadas,
        "Total Aprobado a Pagar ($)": p.totalAprobado,
        "Total Pendiente ($)": p.totalPendiente,
      }));

      rowsResumen.sort((a, b) => {
        const osA = a["N° OS"] || "ZZZZ";
        const osB = b["N° OS"] || "ZZZZ";
        return osA.localeCompare(osB, undefined, { numeric: true });
      });

      // Agregar fila de Totales al final del resumen
      const totalGeneralAprobado = rowsResumen.reduce((acc, r) => acc + r["Total Aprobado a Pagar ($)"], 0);
      const totalGeneralPendiente = rowsResumen.reduce((acc, r) => acc + r["Total Pendiente ($)"], 0);
      const totalJornadasCount = rowsResumen.reduce((acc, r) => acc + r["Cant. Jornadas"], 0);

      rowsResumen.push({
        "APELLIDO Y NOMBRE": "--- TOTAL GENERAL ---",
        "DNI": "-",
        "CUIT": "-",
        "Fecha de Nacimiento": "-",
        "Teléfono": "-",
        "Email": "-",
        "Sector": "-",
        "N° OS": "-",
        "CBU / Alias Transferencia": "-",
        "Cant. Jornadas": totalJornadasCount,
        "Total Aprobado a Pagar ($)": totalGeneralAprobado,
        "Total Pendiente ($)": totalGeneralPendiente,
      });

      // 2. Detalle individual de cada jornada (desglosado por jornada / solicitud)
      const rowsDetalle: Array<Record<string, any>> = data.shifts.map((s) => ({
        "N° OS": (s as any).numeroOS || "-",
        "Fecha Prestación": formatDateDDMMYYYY(s.fecha),
        "Fecha Carga": formatDateDDMMYYYY(s.createdAt),
        "Fecha Aprobación": s.status === ShiftStatus.APROBADO && s.fechaRevision ? formatDateDDMMYYYY(s.fechaRevision) : "-",
        "APELLIDO Y NOMBRE": formatFullNameUpper(s.staffMember.apellido, s.staffMember.nombre),
        "DNI": (s.staffMember as any).user?.dni || "-",
        "CUIT": s.staffMember.cuitCuil || "-",
        "Fecha de Nacimiento": formatDateDDMMYYYY((s.staffMember as any).user?.birthDate),
        "Teléfono": (s.staffMember as any).telefono || (s.staffMember as any).user?.celular || "-",
        "Email": s.staffMember.email,
        "Sector": SECTORS.find((sec) => sec.value === s.staffMember.sector)?.label || s.staffMember.sector,
        "Motivo": s.titulo || TIPO_LABELS[s.tipo] || s.tipo,
        "Tarea Realizada": s.descripcion || "-",
        "Monto ($)": s.monto,
        "Estado": s.status as string,
        "CBU / Alias": s.staffMember.cbuAlias || "-",
        "Aprobado Por": s.aprobadoPor || "-",
        "Motivo Rechazo": s.motivoRechazo || "-",
        "Evidencia": s.comprobanteUrl || "-",
      }));

      rowsDetalle.sort((a, b) => {
        const osA = a["N° OS"] || "ZZZZ";
        const osB = b["N° OS"] || "ZZZZ";
        return osA.localeCompare(osB, undefined, { numeric: true });
      });

      const totalMontoDetalle = rowsDetalle.reduce((acc, r) => acc + (typeof r["Monto ($)"] === "number" ? r["Monto ($)"] : 0), 0);

      rowsDetalle.push({
        "N° OS": "--- TOTAL",
        "Fecha Prestación": `(${rowsDetalle.length} solicitudes)`,
        "Fecha Carga": "-",
        "Fecha Aprobación": "-",
        "APELLIDO Y NOMBRE": "---",
        "DNI": "-",
        "CUIT": "-",
        "Fecha de Nacimiento": "-",
        "Teléfono": "-",
        "Email": "-",
        "Sector": "-",
        "Motivo": "-",
        "Tarea Realizada": "-",
        "Monto ($)": totalMontoDetalle,
        "Estado": "-",
        "CBU / Alias": "-",
        "Aprobado Por": "-",
        "Motivo Rechazo": "-",
        "Evidencia": "-",
      });

      const workbook = XLSX.utils.book_new();

      // Hoja 1: Detalle de Jornadas (Hoja activa y principal para ver todas las solicitudes)
      const wsDetalle = XLSX.utils.json_to_sheet(rowsDetalle);
      wsDetalle["!cols"] = [
        { wch: 12 }, // N° OS
        { wch: 16 }, // Fecha Prestación
        { wch: 14 }, // Fecha Carga
        { wch: 16 }, // Fecha Aprobación
        { wch: 28 }, // APELLIDO Y NOMBRE
        { wch: 13 }, // DNI
        { wch: 16 }, // CUIT
        { wch: 18 }, // Fecha de Nacimiento
        { wch: 16 }, // Teléfono
        { wch: 24 }, // Email
        { wch: 18 }, // Sector
        { wch: 18 }, // Motivo
        { wch: 24 }, // Tarea Realizada
        { wch: 14 }, // Monto ($)
        { wch: 14 }, // Estado
        { wch: 24 }, // CBU / Alias
        { wch: 18 }, // Aprobado Por
        { wch: 22 }, // Motivo Rechazo
        { wch: 42 }, // Evidencia
      ];
      XLSX.utils.book_append_sheet(workbook, wsDetalle, "Detalle de Jornadas");

      // Hoja 2: Resumen por Persona
      const wsResumen = XLSX.utils.json_to_sheet(rowsResumen);
      wsResumen["!cols"] = [
        { wch: 28 }, { wch: 13 }, { wch: 16 }, { wch: 18 }, { wch: 16 },
        { wch: 24 }, { wch: 18 }, { wch: 24 }, { wch: 24 },
        { wch: 14 }, { wch: 24 }, { wch: 18 },
      ];
      XLSX.utils.book_append_sheet(workbook, wsResumen, "Resumen por Persona");

      const mesNombre = exportMonth === "TODOS" ? "Periodo_Completo" : MESES[Number(exportMonth) - 1];
      const sectorNombre = exportSector === "TODOS" ? "Todos_Sectores" : exportSector;
      const fileName = `Liquidacion_Staff_${mesNombre}_${exportYear}_${sectorNombre}.xlsx`;

      XLSX.writeFile(workbook, fileName);
      setIsExportModalOpen(false);
    } catch (err: any) {
      alert(err.message || "Error al generar el archivo Excel");
    } finally {
      setIsExporting(false);
    }
  };

  // Crear nuevo miembro de staff
  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberNombre.trim() || !newMemberApellido.trim() || !newMemberEmail.trim()) {
      setMemberFormError("Nombre, apellido y email son requeridos");
      return;
    }

    setSavingMember(true);
    setMemberFormError(null);

    try {
      await createStaffMember({
        nombre: newMemberNombre,
        apellido: newMemberApellido,
        email: newMemberEmail,
        sector: newMemberSector,
        rol: newMemberRol,
        cuitCuil: newMemberCuit || undefined,
        cbuAlias: newMemberCbu || undefined,
        telefono: newMemberTelefono || undefined,
      });

      const refreshed = await getStaffMembers();
      setMembers(refreshed);
      setIsMemberModalOpen(false);

      // Limpiar formulario
      setNewMemberNombre("");
      setNewMemberApellido("");
      setNewMemberEmail("");
      setNewMemberTelefono("");
      setNewMemberCuit("");
      setNewMemberCbu("");
    } catch (err: any) {
      setMemberFormError(err.message || "Error al agregar miembro");
    } finally {
      setSavingMember(false);
    }
  };

  // Toggle estado activo de miembro
  const handleToggleMemberActive = async (memberId: string, currentStatus: boolean) => {
    startTransition(async () => {
      try {
        await toggleStaffMemberActive(memberId, !currentStatus);
        const refreshed = await getStaffMembers();
        setMembers(refreshed);
      } catch (err: any) {
        alert(err.message || "Error al cambiar estado");
      }
    });
  };

  // Borrar miembro del staff
  const handleDeleteStaffMember = async (memberId: string, name: string) => {
    if (!confirm(`¿Estás seguro de que querés borrar a ${name} del staff? Se revocará su acceso a /staff de inmediato.`)) {
      return;
    }
    startTransition(async () => {
      try {
        await deleteStaffMember(memberId);
        const refreshed = await getStaffMembers();
        setMembers(refreshed);
      } catch (err: any) {
        alert(err?.message || "Error al eliminar miembro");
      }
    });
  };

  // Guardar tarifa
  const handleSaveRate = async (sector: StaffSector, tipo: ShiftType, monto: number) => {
    startTransition(async () => {
      try {
        await updateStaffRate(sector, tipo, monto);
        const refreshed = await getStaffRates();
        setRates(refreshed);
        alert("Tarifa actualizada exitosamente");
      } catch (err: any) {
        alert(err.message || "Error al actualizar tarifa");
      }
    });
  };

  return (
    <div className="min-h-screen bg-[#050b1a] text-white p-4 sm:p-6 md:p-10 font-sans relative overflow-hidden">
      {/* Luces sutiles de fondo */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-brand-yellow/5 rounded-full blur-[140px] pointer-events-none"></div>
      <div className="absolute top-1/3 -right-40 w-96 h-96 bg-emerald-500/5 rounded-full blur-[140px] pointer-events-none"></div>

      <div className="max-w-7xl mx-auto w-full relative z-10 space-y-8">
        {/* Header Superior */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-yellow/10 border border-brand-yellow/30 text-brand-yellow text-xs font-bold mb-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Administración de Pagos & Liquidaciones</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black text-white tracking-wide">
              Gestión de Staff y Jornadas
            </h1>
            <p className="text-xs sm:text-sm text-neutral-400 mt-1">
              Aprobación de shows, programas extras y ensayos por sector (Video, Sonido, Producción).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/staff"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white border border-white/10 text-xs sm:text-sm font-semibold transition-colors"
            >
              <span>Ver mi portal staff</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>

            {isSuperAdmin ? (
              <Link
                href="/control-updr-admin"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-yellow/10 hover:bg-brand-yellow/20 text-brand-yellow border border-brand-yellow/30 text-xs sm:text-sm font-semibold transition-colors"
              >
                <span>← Panel Admin General</span>
              </Link>
            ) : (
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white border border-white/10 text-xs sm:text-sm font-semibold transition-colors"
              >
                <span>← Volver a la Web</span>
              </Link>
            )}
          </div>
        </header>

        {/* Pestañas de Navegación del Módulo */}
        <div className="flex border-b border-white/10 gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab("APROBACIONES")}
            className={`px-5 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === "APROBACIONES"
                ? "border-brand-yellow text-brand-yellow bg-brand-yellow/5"
                : "border-transparent text-neutral-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Aprobación de Jornadas</span>
            {shiftsData.metrics.pendientesCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[11px] font-mono border border-amber-500/40">
                {shiftsData.metrics.pendientesCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("PREVIAS")}
            className={`px-5 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === "PREVIAS"
                ? "border-brand-yellow text-brand-yellow bg-brand-yellow/5"
                : "border-transparent text-neutral-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <FolderArchive className="w-4 h-4" />
            <span>Jornadas Previas (Historial)</span>
            {previasSummary.totalJornadas > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-brand-yellow/15 text-brand-yellow text-[11px] font-mono font-bold">
                {previasSummary.totalJornadas}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("STAFF")}
            className={`px-5 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === "STAFF"
                ? "border-brand-yellow text-brand-yellow bg-brand-yellow/5"
                : "border-transparent text-neutral-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Miembros del Staff</span>
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-neutral-300 text-[11px] font-mono">
              {members.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("TARIFAS")}
            className={`px-5 py-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === "TARIFAS"
                ? "border-brand-yellow text-brand-yellow bg-brand-yellow/5"
                : "border-transparent text-neutral-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Tarifario Base</span>
          </button>
        </div>

        {/* ======================================================== */}
        {/* TAB 1: APROBACIÓN DE JORNADAS Y LIQUIDACIÓN             */}
        {/* ======================================================== */}
        {activeTab === "APROBACIONES" && (
          <div className="space-y-6">
            {/* Tarjetas de Resumen General */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5 backdrop-blur-md">
                <div className="flex items-center justify-between text-emerald-400 mb-1">
                  <span className="text-xs uppercase font-bold tracking-wider">Total Aprobado</span>
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-emerald-300">
                  {formatCurrency(shiftsData.metrics.totalAprobado)}
                </div>
                <p className="text-[11px] text-emerald-400/80 mt-1">
                  {shiftsData.metrics.aprobadasCount} jornada(s) lista(s) para pagar
                </p>
              </div>

              <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 backdrop-blur-md">
                <div className="flex items-center justify-between text-amber-400 mb-1">
                  <span className="text-xs uppercase font-bold tracking-wider">Total Pendiente</span>
                  <Clock className="w-5 h-5" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-amber-300">
                  {formatCurrency(shiftsData.metrics.totalPendiente)}
                </div>
                <p className="text-[11px] text-amber-400/80 mt-1">
                  {shiftsData.metrics.pendientesCount} jornada(s) por revisar
                </p>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-md">
                <div className="flex items-center justify-between text-neutral-400 mb-1">
                  <span className="text-xs uppercase font-bold tracking-wider">Desglose Sonido</span>
                  <span>🎧</span>
                </div>
                <div className="text-xl sm:text-2xl font-black text-white">
                  {formatCurrency(shiftsData.sectorBreakdown.SONIDO.totalAprobado)}
                </div>
                <p className="text-[11px] text-neutral-400 mt-1">
                  {shiftsData.sectorBreakdown.SONIDO.count} jornadas registradas
                </p>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-md">
                <div className="flex items-center justify-between text-neutral-400 mb-1">
                  <span className="text-xs uppercase font-bold tracking-wider">Desglose Video</span>
                  <span>📹</span>
                </div>
                <div className="text-xl sm:text-2xl font-black text-white">
                  {formatCurrency(shiftsData.sectorBreakdown.VIDEO.totalAprobado)}
                </div>
                <p className="text-[11px] text-neutral-400 mt-1">
                  {shiftsData.sectorBreakdown.VIDEO.count} jornadas registradas
                </p>
              </div>
            </div>

            {/* Barra de Diferenciación por Motivo (UPDR, TXLM, LA BANDURRIA, UPDF) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(
                [
                  { key: ShiftType.UPDR, icon: "📺", label: "UPDR", color: "emerald" },
                  { key: ShiftType.TXLM, icon: "🎬", label: "TXLM", color: "cyan" },
                  { key: ShiftType.LA_BANDURRIA, icon: "🎸", label: "LA BANDURRIA", color: "amber" },
                  { key: ShiftType.UPDF, icon: "⚡", label: "UPDF", color: "purple" },
                ] as const
              ).map((m) => {
                const isActive = filterTipo === m.key;
                const b = (shiftsData as any).tipoBreakdown?.[m.key];
                const count = b?.count ?? 0;
                const total = (b?.totalAprobado ?? 0) + (b?.totalPendiente ?? 0);
                const colorMap = {
                  emerald: {
                    active: "bg-emerald-500/20 border-emerald-500/50 shadow-md ring-1 ring-emerald-400",
                    idle: "bg-emerald-500/5 border-emerald-500/20 hover:bg-emerald-500/10",
                    iconBg: "bg-emerald-500/10",
                    title: "text-emerald-400",
                    amount: "text-emerald-300",
                  },
                  cyan: {
                    active: "bg-cyan-500/20 border-cyan-500/50 shadow-md ring-1 ring-cyan-400",
                    idle: "bg-cyan-500/5 border-cyan-500/20 hover:bg-cyan-500/10",
                    iconBg: "bg-cyan-500/10",
                    title: "text-cyan-400",
                    amount: "text-cyan-300",
                  },
                  amber: {
                    active: "bg-amber-500/20 border-amber-500/50 shadow-md ring-1 ring-amber-400",
                    idle: "bg-amber-500/5 border-amber-500/20 hover:bg-amber-500/10",
                    iconBg: "bg-amber-500/10",
                    title: "text-amber-400",
                    amount: "text-amber-300",
                  },
                  purple: {
                    active: "bg-purple-500/20 border-purple-500/50 shadow-md ring-1 ring-purple-400",
                    idle: "bg-purple-500/5 border-purple-500/20 hover:bg-purple-500/10",
                    iconBg: "bg-purple-500/10",
                    title: "text-purple-400",
                    amount: "text-purple-300",
                  },
                }[m.color];
                return (
                  <div
                    key={m.key}
                    onClick={() => {
                      const next = isActive ? "TODOS" : m.key;
                      setFilterTipo(next);
                      applyFilters({ tipo: next });
                    }}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                      isActive ? colorMap.active : colorMap.idle
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={`text-2xl p-2 rounded-xl ${colorMap.iconBg}`}>{m.icon}</span>
                      <div>
                        <div className={`text-xs uppercase font-bold ${colorMap.title}`}>{m.label}</div>
                        <div className="text-lg font-black text-white">{count} jornadas</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={`text-xs font-mono font-bold ${colorMap.amount}`}>
                        {formatCurrency(total)}
                      </div>
                      <div className="text-[10px] text-neutral-400">
                        {isActive ? "Filtrado (clic para ver todos)" : `Clic para ver ${m.label}`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Barra de Filtros */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-5 backdrop-blur-md space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2 text-xs font-bold text-brand-yellow uppercase tracking-wider">
                  <Filter className="w-4 h-4" />
                  <span>Filtros de Búsqueda</span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      startTransition(async () => {
                        const res = await syncAdminGoogleSheets(filterMonth, filterYear);
                        if (res.synced) {
                          const mesesLabel =
                            res.syncedMonths && res.syncedMonths.length > 0
                              ? res.syncedMonths.map((m) => `${MESES[m - 1] || m} ${filterYear}`).join(", ")
                              : `${filterMonth === "TODOS" ? `Período ${filterYear}` : `${MESES[Number(filterMonth) - 1]} ${filterYear}`}`;
                          alert(`✅ Google Sheets sincronizado (${res.count ?? 0} jornadas en ${mesesLabel}).`);
                        } else if (res.reason === "GOOGLE_SHEETS_WEBHOOK_URL_NOT_SET") {
                          alert("⚠️ Falta configurar la variable de entorno GOOGLE_SHEETS_WEBHOOK_URL en Vercel / .env.");
                        } else {
                          alert(`⚠️ No se pudo sincronizar Google Sheets (${res.reason || "error"}).`);
                        }
                      });
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 text-xs font-bold transition-all shadow-sm hover:scale-[1.02] disabled:opacity-50"
                    title="Enviar ahora los datos del período o mes seleccionado a Google Sheets"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isPending ? "animate-spin" : ""}`} />
                    <span>Sincronizar Google Sheets</span>
                  </button>

                  <button
                    onClick={() => {
                      setExportMonth(filterMonth);
                      setExportYear(filterYear);
                      setExportSector(filterSector);
                      setExportStatus(filterStatus === "TODOS" ? "TODOS" : filterStatus);
                      setIsExportModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold transition-all shadow-sm hover:scale-[1.02]"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Exportar a Excel por Mes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsDeleteAllShiftsModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/35 text-xs font-bold transition-all shadow-sm hover:scale-[1.02]"
                    title="Borrar todas las solicitudes de jornadas con confirmación previa"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-400" />
                    <span>Borrar Todas las Solicitudes</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {/* Filtro Sector */}
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-neutral-400 mb-1">
                    Sector
                  </label>
                  <select
                    value={filterSector}
                    onChange={(e) => {
                      const val = e.target.value as StaffSector | "TODOS";
                      setFilterSector(val);
                      applyFilters({ sector: val });
                    }}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow"
                  >
                    <option value="TODOS">Todos los sectores</option>
                    {SECTORS.map((sec) => (
                      <option key={sec.value} value={sec.value} className="bg-neutral-900">
                        {sec.icon} {sec.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Filtro Motivo (SHOW, JORNADA_ADICIONAL, MENSUAL) */}
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-neutral-400 mb-1">
                    Motivo
                  </label>
                  <select
                    value={filterTipo}
                    onChange={(e) => {
                      const val = e.target.value as ShiftType | "TODOS";
                      setFilterTipo(val);
                      applyFilters({ tipo: val });
                    }}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow font-semibold"
                  >
                    <option value="TODOS">Todos los motivos ({shiftsData.metrics.totalJornadas})</option>
                    <option value={ShiftType.UPDR} className="bg-neutral-900 text-emerald-300">
                      📺 UPDR ({(shiftsData as any).tipoBreakdown?.UPDR?.count ?? 0})
                    </option>
                    <option value={ShiftType.TXLM} className="bg-neutral-900 text-cyan-300">
                      🎬 TXLM ({(shiftsData as any).tipoBreakdown?.TXLM?.count ?? 0})
                    </option>
                    <option value={ShiftType.LA_BANDURRIA} className="bg-neutral-900 text-amber-300">
                      🎸 LA BANDURRIA ({(shiftsData as any).tipoBreakdown?.LA_BANDURRIA?.count ?? 0})
                    </option>
                    <option value={ShiftType.UPDF} className="bg-neutral-900 text-purple-300">
                      ⚡ UPDF ({(shiftsData as any).tipoBreakdown?.UPDF?.count ?? 0})
                    </option>
                  </select>
                </div>

                {/* Filtro Estado */}
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-neutral-400 mb-1">
                    Estado
                  </label>
                  <select
                    value={filterStatus}
                    onChange={(e) => {
                      const val = e.target.value as ShiftStatus | "TODOS";
                      setFilterStatus(val);
                      applyFilters({ status: val });
                    }}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow font-semibold"
                  >
                    <option value="TODOS">Todos los estados ({shiftsData.metrics.totalJornadas})</option>
                    <option value={ShiftStatus.PENDIENTE} className="bg-neutral-900 text-amber-300">
                      🟡 Solo Pendientes ({shiftsData.metrics.pendientesCount})
                    </option>
                    <option value={ShiftStatus.APROBADO} className="bg-neutral-900 text-emerald-300">
                      🟢 Aprobados ({shiftsData.metrics.aprobadasCount})
                    </option>
                    <option value={ShiftStatus.RECHAZADO} className="bg-neutral-900 text-red-300">
                      🔴 Desaprobados ({shiftsData.metrics.rechazadasCount})
                    </option>
                  </select>
                </div>

                {/* Filtro Mes y Año */}
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-neutral-400 mb-1">
                    Período (Mes / Año)
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={filterMonth}
                      onChange={(e) => {
                        const val = e.target.value === "TODOS" ? "TODOS" : Number(e.target.value);
                        setFilterMonth(val);
                        applyFilters({ mes: val });
                      }}
                      className="flex-1 min-w-0 bg-black/40 border border-white/15 rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow"
                    >
                      <option value="TODOS" className="bg-neutral-900">
                        {filterYear <= 2026 ? `Período ${filterYear} (Nov - Dic)` : `Período ${filterYear}`}
                      </option>
                      {getAvailableMonths(filterYear).map((m) => (
                        <option key={m.value} value={m.value} className="bg-neutral-900">
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={filterYear}
                      onChange={(e) => {
                        const newYear = Number(e.target.value);
                        const nextMonth =
                          newYear <= 2026 && filterMonth !== "TODOS" && filterMonth < 11 ? 11 : filterMonth;
                        setFilterYear(newYear);
                        setFilterMonth(nextMonth);
                        applyFilters({ anio: newYear, mes: nextMonth });
                      }}
                      className="w-20 bg-black/40 border border-white/15 rounded-xl px-2 py-2 text-xs text-white font-semibold focus:outline-none focus:border-brand-yellow"
                    >
                      {availableYears.map((y) => (
                        <option key={y} value={y} className="bg-neutral-900">
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Buscador de Persona / Título */}
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-neutral-400 mb-1">
                    Buscar
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Nombre, motivo, OS o DNI..."
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        applyFilters({ search: e.target.value });
                      }}
                      className="w-full bg-black/40 border border-white/15 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-brand-yellow"
                    />
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2.5" />
                  </div>
                </div>
              </div>
            </div>

            {/* Selector de Modo de Vista */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <div className="inline-flex p-1 bg-black/40 border border-white/10 rounded-2xl flex-wrap">
                <button
                  type="button"
                  onClick={() => setViewMode("INDIVIDUAL")}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                    viewMode === "INDIVIDUAL"
                      ? "bg-brand-yellow text-black shadow-md"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Solicitudes Separadas ({shiftsData.shifts.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("TABLA")}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                    viewMode === "TABLA"
                      ? "bg-brand-yellow text-black shadow-md"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Vista en Tabla ({shiftsData.shifts.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("CONSOLIDADA")}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                    viewMode === "CONSOLIDADA"
                      ? "bg-brand-yellow text-black shadow-md"
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Resumen por Persona ({solicitudesMensuales.length})</span>
                </button>
              </div>

              {viewMode === "CONSOLIDADA" && solicitudesMensuales.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleExpandAll}
                  className="text-xs text-neutral-400 hover:text-brand-yellow transition-colors font-semibold flex items-center gap-1 self-end sm:self-center"
                >
                  <span>
                    {expandedSolicitudIds.length === solicitudesMensuales.length
                      ? "Contraer todos los desgloses"
                      : "Expandir todos los desgloses"}
                  </span>
                  {expandedSolicitudIds.length === solicitudesMensuales.length ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            {/* VISTA 1: SOLICITUDES SEPARADAS (INDIVIDUALES) - VISTA PRINCIPAL */}
            {viewMode === "INDIVIDUAL" && (
              <div className="space-y-4">
                {sortedDetailedShifts.length === 0 ? (
                  <div className="bg-white/5 border border-dashed border-white/15 rounded-3xl p-10 text-center text-neutral-400 text-xs">
                    No se encontraron solicitudes con los filtros seleccionados.
                  </div>
                ) : (
                  sortedDetailedShifts.map((shift) => {
                    const tipoInfo = TIPO_CONFIG[shift.tipo] || TIPO_CONFIG.UPDR;
                    const secInfo = SECTORS.find((s) => s.value === shift.staffMember.sector);
                    const dniCuit = shift.staffMember.cuitCuil || (shift.staffMember as any).user?.dni || "-";
                    const telefono = (shift.staffMember as any).telefono || (shift.staffMember as any).user?.celular || "-";
                    const isPending = shift.status === ShiftStatus.PENDIENTE;
                    const isApproved = shift.status === ShiftStatus.APROBADO;
                    const isRejected = shift.status === ShiftStatus.RECHAZADO;

                    return (
                      <div
                        key={shift.id}
                        className={`bg-white/5 border rounded-2xl overflow-hidden backdrop-blur-md transition-all hover:border-white/20 ${
                          isPending
                            ? "border-amber-500/30 shadow-[0_0_20px_rgba(245,158,11,0.06)]"
                            : isApproved
                            ? "border-emerald-500/25"
                            : "border-red-500/20"
                        }`}
                      >
                        <div className="p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-5 bg-gradient-to-r from-white/[0.03] to-transparent">
                          {/* Datos de la Solicitud */}
                          <div className="space-y-3 flex-1">
                            {/* Badges superiores: N° OS, Tipo, Sector, Estado */}
                            <div className="flex flex-wrap items-center gap-2">
                              {/* N° OS individual destacado */}
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-yellow/15 border border-brand-yellow/40 text-brand-yellow text-xs font-mono font-bold shadow-sm">
                                <Hash className="w-3.5 h-3.5 text-brand-yellow" />
                                <span>{(shift as any).numeroOS || "OS Asignada"}</span>
                              </span>

                              {/* Motivo de Jornada con badge y color distintivo */}
                              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${tipoInfo.badge}`}>
                                <span>{tipoInfo.icon}</span>
                                <span>{shift.titulo || tipoInfo.label}</span>
                              </span>

                              {/* Sector */}
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-neutral-300 text-xs font-medium">
                                <span>{secInfo?.icon || "⚡"}</span>
                                <span>{secInfo?.label || shift.staffMember.sector}</span>
                              </span>

                              {/* Estado */}
                              {isApproved && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>SOLICITUD APROBADA</span>
                                </span>
                              )}
                              {isPending && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30 text-[11px] font-bold">
                                  <Clock className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                                  <span>SOLICITUD PENDIENTE</span>
                                </span>
                              )}
                              {isRejected && (
                                <span
                                  title={`Motivo: ${shift.motivoRechazo || "Sin motivo especificado"}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-500/10 text-red-300 border border-red-500/30 text-[11px] font-bold cursor-help"
                                >
                                  <XCircle className="w-3.5 h-3.5 text-red-400" />
                                  <span>SOLICITUD DESAPROBADA</span>
                                </span>
                              )}

                              {/* Fecha */}
                              <span className="text-xs text-neutral-400 flex items-center gap-1 ml-auto font-medium">
                                <Calendar className="w-3.5 h-3.5 text-neutral-500" />
                                <span>{formatDate(shift.fecha)}</span>
                              </span>
                            </div>

                            {/* Observaciones, Evidencia y Motivo de Rechazo */}
                            {(shift.descripcion || shift.motivoRechazo || shift.comprobanteUrl) && (
                              <div className="bg-black/30 border border-white/10 rounded-xl p-3.5 space-y-2">
                                {shift.descripcion && (
                                  <div className="text-xs text-neutral-300">
                                    <span className="text-neutral-500 font-semibold mr-1">Tarea Realizada:</span>
                                    {shift.descripcion}
                                  </div>
                                )}
                                {shift.comprobanteUrl && (
                                  <div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenEvidence({
                                          url: shift.comprobanteUrl!,
                                          titulo: shift.titulo,
                                          tecnico: shift.staffMember
                                            ? `${shift.staffMember.apellido} ${shift.staffMember.nombre}`
                                            : undefined,
                                          sector: shift.staffMember?.sector,
                                          fecha: shift.fecha,
                                          monto: shift.monto,
                                          numeroOS: (shift as any).numeroOS,
                                          descripcion: shift.descripcion,
                                        })
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 text-xs font-bold transition-colors cursor-pointer"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Ver Evidencia / Presupuesto Adjunto</span>
                                    </button>
                                  </div>
                                )}
                                {shift.motivoRechazo && (
                                  <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg p-2.5">
                                    <span className="font-bold text-red-400">Motivo de Rechazo:</span> {shift.motivoRechazo}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Datos del Técnico y Facturación */}
                            <div className="bg-black/40 border border-white/10 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                  TÉCNICO / SOLICITANTE:
                                </span>
                                <span className="text-white font-bold text-sm">
                                  {shift.staffMember.nombre} {shift.staffMember.apellido}
                                </span>
                              </div>
                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                  DNI / CUIT:
                                </span>
                                <span className="text-brand-yellow font-mono font-semibold text-xs">
                                  {dniCuit}
                                </span>
                              </div>
                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                  TELÉFONO:
                                </span>
                                <span className="text-emerald-400 font-mono font-semibold text-xs flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-neutral-400" />
                                  <span>{telefono}</span>
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Resumen Económico y Botones de Acción */}
                          <div className="flex flex-col sm:flex-row xl:flex-col items-start sm:items-center xl:items-end justify-between xl:justify-center gap-4 pt-3 xl:pt-0 border-t xl:border-t-0 border-white/10 shrink-0">
                            <div className="text-left xl:text-right">
                              <div className="text-[11px] uppercase tracking-wider text-neutral-400 font-bold">
                                Monto de la Solicitud
                              </div>
                              <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                                {formatCurrency(shift.monto)}
                              </div>
                              {shift.staffMember.cbuAlias && (
                                <div className="text-[10px] font-mono text-neutral-400 mt-1">
                                  CBU/Alias: {shift.staffMember.cbuAlias}
                                </div>
                              )}
                              {shift.aprobadoPor && (
                                <div className="text-[10px] text-emerald-400 mt-0.5">
                                  ✓ Aprobado por: {shift.aprobadoPor}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                              {shift.status !== ShiftStatus.APROBADO && (
                                <button
                                  onClick={() => handleApprove(shift.id)}
                                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-black font-bold text-xs transition-all shadow-md active:scale-95"
                                  title="Aprobar esta solicitud individual"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>Aprobar</span>
                                </button>
                              )}

                              {shift.status !== ShiftStatus.RECHAZADO && (
                                <button
                                  onClick={() => handleOpenRejectModal(shift.id)}
                                  className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-bold transition-colors"
                                  title="Desaprobar solicitud"
                                >
                                  <XCircle className="w-4 h-4" />
                                  <span>Desaprobar</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleDeleteShift(shift.id, `${shift.staffMember.nombre} - ${shift.titulo}`)}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 hover:text-purple-200 border border-purple-500/35 text-xs font-bold transition-all shadow-sm"
                                title="Borrar solicitud definitivamente (se eliminará también del panel del usuario)"
                              >
                                <Trash2 className="w-4 h-4 text-purple-400" />
                                <span>Borrar Solicitud</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* VISTA 2: RESUMEN CONSOLIDADO POR PERSONA */}
            {viewMode === "CONSOLIDADA" && (
              <div className="space-y-4">
                {solicitudesMensuales.length === 0 ? (
                  <div className="bg-white/5 border border-dashed border-white/15 rounded-3xl p-10 text-center text-neutral-400 text-xs">
                    No se encontraron solicitudes con los filtros seleccionados.
                  </div>
                ) : (
                  solicitudesMensuales.map((sol) => {
                    const isExpanded = expandedSolicitudIds.includes(sol.staffMemberId);
                    const secInfo = SECTORS.find((s) => s.value === sol.sector);
                    const pendingShifts = sol.shifts.filter((s) => s.status === ShiftStatus.PENDIENTE);
                    const hasPending = pendingShifts.length > 0;

                    return (
                      <div
                        key={sol.staffMemberId}
                        className={`bg-white/5 border rounded-2xl overflow-hidden backdrop-blur-md transition-all ${
                          hasPending
                            ? "border-amber-500/30 shadow-[0_0_20px_rgba(245,158,11,0.06)]"
                            : sol.status === ShiftStatus.APROBADO
                            ? "border-emerald-500/20"
                            : "border-white/10"
                        }`}
                      >
                        {/* Ficha Principal de la Solicitud */}
                        <div className="p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-5 bg-gradient-to-r from-white/[0.03] to-transparent">
                          {/* Datos del Técnico / Solicitante */}
                          <div className="space-y-3 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-yellow/15 border border-brand-yellow/40 text-brand-yellow text-xs font-bold">
                                <span>{secInfo?.icon || "⚡"}</span>
                                <span>{secInfo?.label || sol.sector}</span>
                              </span>

                              {sol.status === ShiftStatus.APROBADO && (
                                <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>SOLICITUD APROBADA</span>
                                </span>
                              )}
                              {sol.status === ShiftStatus.PENDIENTE && (
                                <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30 text-[11px] font-bold">
                                  <Clock className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                                  <span>SOLICITUD PENDIENTE</span>
                                </span>
                              )}
                              {sol.status === ShiftStatus.RECHAZADO && (
                                <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-red-500/10 text-red-300 border border-red-500/30 text-[11px] font-bold">
                                  <XCircle className="w-3.5 h-3.5 text-red-400" />
                                  <span>SOLICITUD DESAPROBADA</span>
                                </span>
                              )}

                              <span className="text-xs text-neutral-400">
                                • {sol.cantJornadas} jornada{sol.cantJornadas === 1 ? "" : "s"} extra{sol.cantJornadas === 1 ? "" : "s"}
                              </span>

                              {(() => {
                                const evidences = sol.shifts
                                  .filter((s) => s.comprobanteUrl)
                                  .map((s) => ({
                                    url: s.comprobanteUrl!,
                                    titulo: s.titulo,
                                    fecha: s.fecha,
                                    monto: s.monto,
                                    numeroOS: (s as any).numeroOS,
                                    descripcion: s.descripcion,
                                  }));
                                if (evidences.length === 0) return null;
                                return (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenEvidence({
                                        url: evidences[0].url,
                                        titulo: evidences[0].titulo,
                                        tecnico: `${sol.apellido} ${sol.nombre}`,
                                        sector: sol.sector,
                                        fecha: evidences[0].fecha,
                                        monto: evidences[0].monto,
                                        numeroOS: evidences[0].numeroOS,
                                        descripcion: evidences[0].descripcion,
                                        allEvidences: evidences.length > 1 ? evidences : undefined,
                                        currentIndex: 0,
                                      });
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-bold transition-all cursor-pointer shadow-sm active:scale-95"
                                    title={evidences.length > 1 ? `Ver ${evidences.length} evidencias adjuntas in situ` : "Ver evidencia adjunta in situ"}
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>{evidences.length > 1 ? `Ver ${evidences.length} Evidencias` : "Ver Evidencia"}</span>
                                  </button>
                                );
                              })()}
                            </div>

                            {/* Datos Requeridos: NOMBRE, APELLIDO, DNI o CUIT, NUM TELÉFONO, CORREO ELECTRÓNICO */}
                            <div className="bg-black/40 border border-white/10 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-xs">
                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                  NOMBRE:
                                </span>
                                <span className="text-white font-bold text-sm tracking-wide">
                                  {sol.nombre}
                                </span>
                              </div>

                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                  APELLIDO:
                                </span>
                                <span className="text-white font-bold text-sm tracking-wide">
                                  {sol.apellido}
                                </span>
                              </div>

                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                  DNI o CUIT:
                                </span>
                                <span className="text-brand-yellow font-mono font-semibold text-xs">
                                  {sol.dniCuit}
                                </span>
                              </div>

                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                  NUM TELÉFONO:
                                </span>
                                <span className="text-emerald-400 font-mono font-semibold text-xs flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-neutral-400" />
                                  <span>{sol.telefono}</span>
                                </span>
                              </div>

                              <div className="sm:col-span-2">
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                  CORREO ELECTRÓNICO:
                                </span>
                                <span className="text-neutral-200 font-mono text-xs flex items-center gap-1 truncate">
                                  <Mail className="w-3 h-3 text-neutral-400 shrink-0" />
                                  <span>{sol.email}</span>
                                </span>
                              </div>

                              <div>
                                <span className="text-[10px] uppercase font-bold text-neutral-400 block tracking-wider">
                                  N° ORDEN DE SERVICIO (OS):
                                </span>
                                <span className="text-brand-yellow font-mono font-bold text-xs">
                                  {sol.numerosOS.length > 0 ? sol.numerosOS.join(", ") : "OS Asignada"}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Resumen Económico y Acciones para Florencia */}
                          <div className="flex flex-col sm:flex-row xl:flex-col items-start sm:items-center xl:items-end justify-between xl:justify-center gap-4 pt-3 xl:pt-0 border-t xl:border-t-0 border-white/10 shrink-0">
                            <div className="text-left xl:text-right">
                              <div className="text-[11px] uppercase tracking-wider text-neutral-400 font-bold">
                                Total de la Solicitud
                              </div>
                              <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                                {formatCurrency(sol.totalMonto)}
                              </div>
                              <div className="text-[11px] text-neutral-400 mt-0.5">
                                {sol.totalPendiente > 0 && (
                                  <span className="text-amber-400 font-semibold mr-2">
                                    Pendiente: {formatCurrency(sol.totalPendiente)}
                                  </span>
                                )}
                                {sol.totalAprobado > 0 && (
                                  <span className="text-emerald-400 font-semibold">
                                    Aprobado: {formatCurrency(sol.totalAprobado)}
                                  </span>
                                )}
                              </div>
                              {sol.cbuAlias && (
                                <div className="text-[10px] font-mono text-neutral-400 mt-1">
                                  CBU/Alias: {sol.cbuAlias}
                                </div>
                              )}
                              {sol.numerosOS.length > 0 && (
                                <div className="text-[11px] text-brand-yellow font-mono font-bold mt-1">
                                  N° OS: {sol.numerosOS.join(", ")}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                              {hasPending && (
                                <button
                                  onClick={() =>
                                    handleApproveSolicitud(
                                      pendingShifts.map((s) => s.id),
                                      `${sol.nombre} ${sol.apellido}`
                                    )
                                  }
                                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-black font-bold text-xs transition-all shadow-md active:scale-95"
                                  title="Aprobar todas las jornadas pendientes de esta solicitud"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>Aprobar Solicitud Completa</span>
                                </button>
                              )}

                              {sol.shifts.some((s) => s.status !== ShiftStatus.RECHAZADO) && (
                                <button
                                  onClick={() => handleOpenRejectModal(sol.shifts.map((s) => s.id))}
                                  className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-bold transition-colors"
                                  title="Desaprobar solicitud"
                                >
                                  <XCircle className="w-4 h-4" />
                                  <span>Desaprobar</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleDeleteSolicitud(sol.shifts.map((s) => s.id), `${sol.nombre} ${sol.apellido}`)}
                                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 hover:text-purple-200 border border-purple-500/35 text-xs font-bold transition-all shadow-sm"
                                title="Borrar toda la solicitud y sus jornadas (se eliminará también del panel del usuario)"
                              >
                                <Trash2 className="w-4 h-4 text-purple-400" />
                                <span>Borrar Solicitud</span>
                              </button>

                              <button
                                onClick={() => toggleExpandSolicitud(sol.staffMemberId)}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300 border border-white/10 text-xs font-semibold transition-colors"
                              >
                                <span>{isExpanded ? "Ocultar Desglose" : `Ver Desglose (${sol.cantJornadas})`}</span>
                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Desglose Expandible */}
                        {isExpanded && (
                          <div className="p-4 sm:p-5 bg-black/40 border-t border-white/10 space-y-3">
                            <div className="text-[11px] uppercase tracking-wider font-bold text-neutral-400 flex items-center justify-between">
                              <span>Desglose de las {sol.cantJornadas} jornadas extras incluidas:</span>
                              <span className="text-white font-mono">{formatCurrency(sol.totalMonto)}</span>
                            </div>

                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead className="bg-black/30 border-b border-white/10 uppercase tracking-wider text-[10px] text-neutral-400">
                                  <tr>
                                    <th className="p-2.5">Fecha</th>
                                    <th className="p-2.5">Motivo</th>
                                    <th className="p-2.5">Tarea Realizada</th>
                                    <th className="p-2.5">N° OS</th>
                                    <th className="p-2.5 text-right">Monto</th>
                                    <th className="p-2.5 text-center">Estado</th>
                                    <th className="p-2.5 text-center pr-3">Acción</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                  {sol.shifts.map((s) => (
                                    <tr key={s.id} className="hover:bg-white/5 transition-colors">
                                      <td className="p-2.5 whitespace-nowrap font-medium text-neutral-300">
                                        {formatDate(s.fecha)}
                                      </td>
                                      <td className="p-2.5">
                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${TIPO_CONFIG[s.tipo]?.badge || ""}`}>
                                          <span>{TIPO_CONFIG[s.tipo]?.icon || "⚡"}</span>
                                          <span>{s.titulo || TIPO_CONFIG[s.tipo]?.label || s.tipo}</span>
                                        </span>
                                      </td>
                                      <td className="p-2.5 text-neutral-300 max-w-xs truncate">
                                        <div>{s.descripcion || "-"}</div>
                                        {s.comprobanteUrl && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const evidences = sol.shifts
                                                .filter((shiftItem) => shiftItem.comprobanteUrl)
                                                .map((shiftItem) => ({
                                                  shiftId: shiftItem.id,
                                                  url: shiftItem.comprobanteUrl!,
                                                  titulo: shiftItem.titulo,
                                                  fecha: shiftItem.fecha,
                                                  monto: shiftItem.monto,
                                                  numeroOS: (shiftItem as any).numeroOS,
                                                  descripcion: shiftItem.descripcion,
                                                }));
                                              const currentIdx = Math.max(
                                                0,
                                                evidences.findIndex((e) => e.shiftId === s.id)
                                              );
                                              handleOpenEvidence({
                                                url: s.comprobanteUrl!,
                                                titulo: s.titulo,
                                                tecnico: `${sol.apellido} ${sol.nombre}`,
                                                sector: sol.sector,
                                                fecha: s.fecha,
                                                monto: s.monto,
                                                numeroOS: (s as any).numeroOS,
                                                descripcion: s.descripcion,
                                                allEvidences: evidences.length > 1 ? evidences : undefined,
                                                currentIndex: currentIdx,
                                              });
                                            }}
                                            className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 hover:underline font-semibold mt-0.5 cursor-pointer"
                                          >
                                            <Eye className="w-3 h-3" />
                                            <span>Ver Evidencia</span>
                                          </button>
                                        )}
                                      </td>
                                      <td className="p-2.5 font-mono text-brand-yellow font-bold">
                                        {(s as any).numeroOS || "-"}
                                      </td>
                                      <td className="p-2.5 text-right font-black text-white">
                                        {formatCurrency(s.monto)}
                                      </td>
                                      <td className="p-2.5 text-center">
                                        {s.status === ShiftStatus.APROBADO && (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                                            <CheckCircle2 className="w-3 h-3" /> Aprobada
                                          </span>
                                        )}
                                        {s.status === ShiftStatus.PENDIENTE && (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30 text-[10px] font-bold">
                                            <Clock className="w-3 h-3" /> Pendiente
                                          </span>
                                        )}
                                        {s.status === ShiftStatus.RECHAZADO && (
                                          <span
                                            title={`Motivo: ${s.motivoRechazo || "Sin motivo"}`}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/30 text-[10px] font-bold cursor-help"
                                          >
                                            <XCircle className="w-3 h-3" /> Rechazada
                                          </span>
                                        )}
                                      </td>
                                      <td className="p-2.5 text-center pr-3">
                                        <div className="flex items-center justify-center gap-1">
                                          {s.status !== ShiftStatus.APROBADO && (
                                            <button
                                              onClick={() => handleApprove(s.id)}
                                              title="Aprobar esta jornada"
                                              className="p-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                            >
                                              <CheckCircle2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                          {s.status !== ShiftStatus.RECHAZADO && (
                                            <button
                                              onClick={() => handleOpenRejectModal(s.id)}
                                              title="Desaprobar esta jornada"
                                              className="p-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30"
                                            >
                                              <XCircle className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                          <button
                                            onClick={() => handleDeleteShift(s.id, s.titulo)}
                                            title="Eliminar esta jornada definitivamente"
                                            className="p-1 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/35 transition-colors"
                                          >
                                            <Trash2 className="w-3.5 h-3.5 text-purple-400" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* VISTA 3: VISTA EN TABLA DETALLADA */}
            {viewMode === "TABLA" && (
              <>
                {/* Barra de Acciones Masivas */}
                {selectedShiftIds.length > 0 && (
                  <div className="flex items-center justify-between bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 px-4 backdrop-blur-md animate-fadeIn">
                    <div className="flex items-center gap-2 text-xs text-amber-300 font-semibold">
                      <CheckSquare className="w-4 h-4" />
                      <span>{selectedShiftIds.length} jornada(s) pendiente(s) seleccionada(s)</span>
                    </div>
                    <button
                      onClick={handleBatchApprove}
                      className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-black font-bold text-xs transition-all shadow-md"
                    >
                      ✓ Aprobar todas las seleccionadas
                    </button>
                  </div>
                )}

                {/* Tabla de Jornadas */}
                <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden backdrop-blur-md">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-black/40 border-b border-white/10 uppercase tracking-wider text-[11px] text-neutral-400 font-semibold">
                        <tr>
                          <th className="p-3.5 pl-4 w-10">
                            <button
                              type="button"
                              onClick={handleToggleSelectAll}
                              title="Seleccionar todas las pendientes"
                              className="text-neutral-400 hover:text-white"
                            >
                              <CheckSquare className="w-4 h-4" />
                            </button>
                          </th>
                          <th className="p-3.5">Fecha</th>
                          <th className="p-3.5">Staff / Persona</th>
                          <th className="p-3.5">DNI/CUIT & Teléfono</th>
                          <th className="p-3.5">Sector</th>
                          <th className="p-3.5">Motivo</th>
                          <th className="p-3.5">N° OS</th>
                          <th className="p-3.5 text-right">Monto</th>
                          <th className="p-3.5 text-center">Estado</th>
                          <th className="p-3.5 text-center pr-4">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {sortedDetailedShifts.length === 0 ? (
                          <tr>
                            <td colSpan={10} className="p-8 text-center text-neutral-400 text-xs">
                              No se encontraron jornadas con los filtros seleccionados.
                            </td>
                          </tr>
                        ) : (
                          sortedDetailedShifts.map((shift) => {
                            const isPendingShift = shift.status === ShiftStatus.PENDIENTE;
                            const isSelected = selectedShiftIds.includes(shift.id);
                            const secInfo = SECTORS.find((s) => s.value === shift.staffMember.sector);
                            const tipoInfo = TIPO_CONFIG[shift.tipo] || TIPO_CONFIG.UPDR;
                            const dniCuit = shift.staffMember.cuitCuil || (shift.staffMember as any).user?.dni || "-";
                            const telefono = (shift.staffMember as any).telefono || (shift.staffMember as any).user?.celular || "-";

                            return (
                              <tr
                                key={shift.id}
                                className={`hover:bg-white/5 transition-colors ${
                                  isSelected ? "bg-amber-500/5" : ""
                                }`}
                              >
                                <td className="p-3.5 pl-4">
                                  {isPendingShift ? (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleShiftSelection(shift.id)}
                                      className="text-neutral-400 hover:text-white"
                                    >
                                      {isSelected ? (
                                        <CheckSquare className="w-4 h-4 text-brand-yellow" />
                                      ) : (
                                        <Square className="w-4 h-4" />
                                      )}
                                    </button>
                                  ) : (
                                    <span className="w-4 h-4 inline-block text-neutral-600">-</span>
                                  )}
                                </td>

                                <td className="p-3.5 whitespace-nowrap font-medium text-neutral-300">
                                  {formatDate(shift.fecha)}
                                </td>

                                <td className="p-3.5 whitespace-nowrap">
                                  <div className="font-bold text-white">
                                    {shift.staffMember.apellido}, {shift.staffMember.nombre}
                                  </div>
                                  <div className="text-[11px] text-neutral-400">
                                    {shift.staffMember.email}
                                  </div>
                                </td>

                                <td className="p-3.5 whitespace-nowrap font-mono text-[11px] text-neutral-300">
                                  <div className="text-brand-yellow font-semibold">
                                    CUIT/DNI: {dniCuit}
                                  </div>
                                  <div className="text-neutral-400 flex items-center gap-1 text-[10px]">
                                    <Phone className="w-2.5 h-2.5" />
                                    <span>{telefono}</span>
                                  </div>
                                </td>

                                <td className="p-3.5 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[11px] font-medium text-neutral-300">
                                    <span>{secInfo?.icon || "⚡"}</span>
                                    <span>{secInfo?.label || shift.staffMember.sector}</span>
                                  </span>
                                </td>

                                <td className="p-3.5 max-w-xs">
                                  <div className="flex items-center gap-1.5 flex-wrap mb-1">
                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${tipoInfo.badge}`}>
                                      <span>{tipoInfo.icon}</span>
                                      <span>{shift.titulo || tipoInfo.label}</span>
                                    </span>
                                  </div>
                                  {shift.descripcion && (
                                    <div className="text-[11px] text-neutral-400">
                                      {shift.descripcion}
                                    </div>
                                  )}
                                  {shift.comprobanteUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleOpenEvidence({
                                          url: shift.comprobanteUrl!,
                                          titulo: shift.titulo,
                                          tecnico: shift.staffMember
                                            ? `${shift.staffMember.apellido} ${shift.staffMember.nombre}`
                                            : undefined,
                                          sector: shift.staffMember?.sector,
                                          fecha: shift.fecha,
                                          monto: shift.monto,
                                          numeroOS: (shift as any).numeroOS,
                                          descripcion: shift.descripcion,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 hover:underline font-semibold mt-1 cursor-pointer"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>Ver Evidencia</span>
                                    </button>
                                  )}
                                </td>

                                <td className="p-3.5 whitespace-nowrap text-neutral-400 font-mono text-[11px]">
                                  {(shift as any).numeroOS ? (
                                    <div className="text-brand-yellow font-bold text-xs">
                                      {(shift as any).numeroOS}
                                    </div>
                                  ) : (
                                    <span className="text-neutral-500 text-[10px]">-</span>
                                  )}
                                </td>

                                <td className="p-3.5 whitespace-nowrap text-right font-black text-white text-sm">
                                  {formatCurrency(shift.monto)}
                                </td>

                                <td className="p-3.5 whitespace-nowrap text-center">
                                  {shift.status === ShiftStatus.APROBADO && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold">
                                      <CheckCircle2 className="w-3 h-3" /> Aprobado
                                    </span>
                                  )}
                                  {shift.status === ShiftStatus.PENDIENTE && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/30 text-[11px] font-bold">
                                      <Clock className="w-3 h-3" /> Pendiente
                                    </span>
                                  )}
                                  {shift.status === ShiftStatus.RECHAZADO && (
                                    <span
                                      title={`Motivo: ${shift.motivoRechazo || "Sin motivo"}`}
                                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/30 text-[11px] font-bold cursor-help"
                                    >
                                      <XCircle className="w-3 h-3" /> Desaprobado
                                    </span>
                                  )}
                                </td>

                                <td className="p-3.5 whitespace-nowrap text-center pr-4">
                                  <div className="flex items-center justify-center gap-1.5">
                                    {shift.status !== ShiftStatus.APROBADO && (
                                      <button
                                        onClick={() => handleApprove(shift.id)}
                                        title="Aprobar jornada"
                                        className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-colors"
                                      >
                                        <CheckCircle2 className="w-4 h-4" />
                                      </button>
                                    )}

                                    {shift.status !== ShiftStatus.RECHAZADO && (
                                      <button
                                        onClick={() => handleOpenRejectModal(shift.id)}
                                        title="Desaprobar / Rechazar"
                                        className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 transition-colors"
                                      >
                                        <XCircle className="w-4 h-4" />
                                      </button>
                                    )}
                                    <button
                                      onClick={() => handleDeleteShift(shift.id, shift.titulo)}
                                      title="Eliminar esta jornada definitivamente"
                                      className="p-1.5 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 border border-purple-500/35 transition-colors"
                                    >
                                      <Trash2 className="w-4 h-4 text-purple-400" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB PREVIAS: JORNADAS PREVIAS (HISTORIAL Y ARCHIVO)       */}
        {/* ======================================================== */}
        {activeTab === "PREVIAS" && (
          <div className="space-y-5">
            {/* Cabecera limpia y clara */}
            <div className="bg-white/[0.04] border border-white/10 rounded-3xl p-5 sm:p-6 backdrop-blur-md flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-brand-yellow/15 border border-brand-yellow/35 flex items-center justify-center text-brand-yellow shrink-0">
                  <FolderArchive className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-black text-white tracking-wide">
                      Historial de Jornadas
                    </h2>
                    <span className="text-[10px] uppercase font-mono px-2.5 py-0.5 rounded-full bg-brand-yellow/15 text-brand-yellow border border-brand-yellow/30 font-bold">
                      Aprobadas · Desaprobadas · +2 Meses
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400 mt-1 max-w-2xl leading-relaxed">
                    Acá se archivan automáticamente todas las jornadas ya <strong className="text-emerald-400">aprobadas</strong> o <strong className="text-red-400">desaprobadas</strong>, y cada <strong className="text-white">2 meses</strong> los períodos cerrados para consulta histórica y auditoría.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsExportModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-xs font-bold transition-all self-start md:self-center shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>Exportar a Excel</span>
              </button>
            </div>

            {/* KPIs Históricos */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-4">
                <div className="text-[11px] uppercase tracking-wider font-bold text-emerald-400">
                  Total Aprobado
                </div>
                <div className="text-xl sm:text-2xl font-black text-emerald-300 mt-1 font-mono">
                  {formatCurrency(previasSummary.totalAprobado)}
                </div>
                <div className="text-[11px] text-emerald-400/80 mt-0.5">
                  {previasSummary.aprobadasCount} jornada{previasSummary.aprobadasCount === 1 ? "" : "s"}
                </div>
              </div>

              <div className="bg-red-500/10 border border-red-500/25 rounded-2xl p-4">
                <div className="text-[11px] uppercase tracking-wider font-bold text-red-400">
                  Total Desaprobado
                </div>
                <div className="text-xl sm:text-2xl font-black text-red-300 mt-1 font-mono">
                  {formatCurrency(previasSummary.totalRechazado)}
                </div>
                <div className="text-[11px] text-red-400/80 mt-0.5">
                  {previasSummary.rechazadasCount} jornada{previasSummary.rechazadasCount === 1 ? "" : "s"}
                </div>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                <div className="text-[11px] uppercase tracking-wider font-bold text-neutral-400">
                  En Historial
                </div>
                <div className="text-xl sm:text-2xl font-black text-white mt-1 font-mono">
                  {previasSummary.totalJornadas}
                </div>
                <div className="text-[11px] text-neutral-400 mt-0.5">
                  jornada{previasSummary.totalJornadas === 1 ? "" : "s"} archivada{previasSummary.totalJornadas === 1 ? "" : "s"}
                </div>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
                <div className="text-[11px] uppercase tracking-wider font-bold text-neutral-400">
                  Períodos
                </div>
                <div className="text-xl sm:text-2xl font-black text-white mt-1 font-mono">
                  {jornadasPrevias.length}
                </div>
                <div className="text-[11px] text-neutral-400 mt-0.5">
                  mes{jornadasPrevias.length === 1 ? "" : "es"} con registros
                </div>
              </div>
            </div>

            {/* Barra de búsqueda y filtro rápido del Historial */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "TODOS" as const, label: "Todas" },
                  { id: ShiftStatus.APROBADO, label: "Aprobadas" },
                  { id: ShiftStatus.RECHAZADO, label: "Desaprobadas" },
                  { id: "ARCHIVADO_2M" as const, label: "Períodos +2 meses" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreviasFilterStatus(opt.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      previasFilterStatus === opt.id
                        ? "bg-brand-yellow text-black border-brand-yellow shadow-sm"
                        : "bg-black/30 text-neutral-300 border-white/10 hover:border-white/25 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-72">
                <input
                  type="text"
                  placeholder="Buscar por técnico, OS, CUIT o tarea..."
                  value={previasSearchQuery}
                  onChange={(e) => setPreviasSearchQuery(e.target.value)}
                  className="w-full bg-black/40 border border-white/15 rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-brand-yellow"
                />
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2.5" />
                {previasSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setPreviasSearchQuery("")}
                    className="absolute right-2.5 top-2 text-neutral-400 hover:text-white text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Listado de Meses en Historial */}
            {filteredJornadasPrevias.length === 0 ? (
              <div className="bg-white/5 border border-dashed border-white/15 rounded-3xl p-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-white/5 mx-auto flex items-center justify-center text-neutral-400">
                  <FolderArchive className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-white">
                  {jornadasPrevias.length === 0
                    ? "Todavía no hay jornadas en el historial"
                    : "No hay coincidencias con el filtro actual"}
                </h3>
                <p className="text-xs text-neutral-400 max-w-md mx-auto">
                  {jornadasPrevias.length === 0
                    ? "Cuando apruebes o desapruebes jornadas en 'Aprobación de Jornadas' (o cuando pasen 2 meses de un período), aparecerán acá automáticamente."
                    : "Probá limpiando el buscador o cambiando el filtro de estado."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredJornadasPrevias.map((mesGroup) => {
                  const isMonthExpanded = expandedPreviasMeses.includes(mesGroup.key);
                  const allMonthUsersExpanded = mesGroup.usuarios.every((u) =>
                    expandedPreviasUserIds.includes(`${mesGroup.key}-${u.staffMemberId}`)
                  );

                  return (
                    <div
                      key={mesGroup.key}
                      className="bg-white/[0.04] border border-white/10 rounded-2xl overflow-hidden backdrop-blur-md shadow-lg"
                    >
                      {/* Cabecera del Mes */}
                      <div className="p-4 sm:p-5 bg-black/30 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-center gap-3.5">
                          <div className="w-10 h-10 rounded-xl bg-brand-yellow/10 border border-brand-yellow/30 flex items-center justify-center text-brand-yellow shrink-0">
                            <Calendar className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base sm:text-lg font-black text-white tracking-wide uppercase">
                                {mesGroup.mesNombre} {mesGroup.anio}
                              </h3>
                              {mesGroup.isArchivedByAge && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 uppercase">
                                  Archivado (+2 meses)
                                </span>
                              )}
                              <span className="text-xs text-neutral-400">
                                {mesGroup.usuarios.length} persona{mesGroup.usuarios.length === 1 ? "" : "s"} · {mesGroup.totalJornadas} jornada{mesGroup.totalJornadas === 1 ? "" : "s"}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mt-1">
                              <span className="text-emerald-400 font-semibold">
                                Aprobado: {formatCurrency(mesGroup.totalAprobado)} ({mesGroup.aprobadasCount})
                              </span>
                              {mesGroup.rechazadasCount > 0 && (
                                <span className="text-red-400 font-semibold">
                                  • Desaprobado: {formatCurrency(mesGroup.totalRechazado)} ({mesGroup.rechazadasCount})
                                </span>
                              )}
                              {mesGroup.pendientesCount > 0 && (
                                <span className="text-amber-400 font-semibold">
                                  • Sin resolver (+2m): {formatCurrency(mesGroup.totalPendiente)} ({mesGroup.pendientesCount})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 self-end lg:self-center">
                          {isMonthExpanded && mesGroup.usuarios.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const keys = mesGroup.usuarios.map((u) => `${mesGroup.key}-${u.staffMemberId}`);
                                if (allMonthUsersExpanded) {
                                  setExpandedPreviasUserIds((prev) => prev.filter((k) => !keys.includes(k)));
                                } else {
                                  setExpandedPreviasUserIds((prev) => Array.from(new Set([...prev, ...keys])));
                                }
                              }}
                              className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white border border-white/10 text-xs font-semibold transition-colors"
                            >
                              {allMonthUsersExpanded ? "Contraer detalle" : "Expandir todos"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setExportMonth(mesGroup.mes);
                              setExportYear(mesGroup.anio);
                              setIsExportModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white border border-white/10 text-xs font-semibold transition-colors"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Exportar Mes</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedPreviasMeses((prev) =>
                                prev.includes(mesGroup.key)
                                  ? prev.filter((k) => k !== mesGroup.key)
                                  : [...prev, mesGroup.key]
                              );
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-brand-yellow/10 hover:bg-brand-yellow/20 text-brand-yellow border border-brand-yellow/30 text-xs font-bold transition-colors"
                          >
                            <span>{isMonthExpanded ? "Ocultar" : "Ver Mes"}</span>
                            {isMonthExpanded ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Lista compacta de personas del mes */}
                      {isMonthExpanded && (
                        <div className="divide-y divide-white/10">
                          {mesGroup.usuarios.map((u) => {
                            const userKey = `${mesGroup.key}-${u.staffMemberId}`;
                            const isUserExpanded = expandedPreviasUserIds.includes(userKey);
                            const secInfo = SECTORS.find((s) => s.value === u.sector);

                            return (
                              <div key={u.staffMemberId} className="bg-black/20">
                                {/* Fila resumen de persona (clickeable para desplegar tabla) */}
                                <div
                                  onClick={() =>
                                    setExpandedPreviasUserIds((prev) =>
                                      prev.includes(userKey)
                                        ? prev.filter((k) => k !== userKey)
                                        : [...prev, userKey]
                                    )
                                  }
                                  className="p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-white/[0.03] cursor-pointer transition-colors"
                                >
                                  <div className="space-y-1.5 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-base">{secInfo?.icon || "⚡"}</span>
                                      <h4 className="text-sm sm:text-base font-black text-white">
                                        {u.nombre} {u.apellido}
                                      </h4>
                                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/10 text-neutral-300 border border-white/10">
                                        {secInfo?.label || u.sector}
                                      </span>
                                      {u.aprobadasCount > 0 && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                          ✓ {u.aprobadasCount} aprobada{u.aprobadasCount === 1 ? "" : "s"}
                                        </span>
                                      )}
                                      {u.rechazadasCount > 0 && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 border border-red-500/30">
                                          ✗ {u.rechazadasCount} desaprobada{u.rechazadasCount === 1 ? "" : "s"}
                                        </span>
                                      )}
                                      {u.pendientesCount > 0 && (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                          ⏳ {u.pendientesCount} sin resolver
                                        </span>
                                      )}
                                    </div>

                                    {/* Datos esenciales en una sola línea limpia */}
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-400">
                                      <span>
                                        CUIT:{" "}
                                        <strong className="text-brand-yellow font-mono">
                                          {u.dniCuit}
                                        </strong>
                                      </span>
                                      <span className="truncate">{u.email}</span>
                                      {u.telefono && (
                                        <span className="font-mono text-neutral-300">{u.telefono}</span>
                                      )}
                                      {u.cbuAlias && (
                                        <span className="font-mono text-neutral-300">
                                          CBU/Alias: {u.cbuAlias}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                                    <div className="text-left md:text-right">
                                      <div className="text-[10px] uppercase tracking-wider text-neutral-400 font-bold">
                                        {u.totalAprobado > 0 ? "Aprobado a Pagar" : "Total Desaprobado"}
                                      </div>
                                      <div
                                        className={`text-lg sm:text-xl font-black font-mono ${
                                          u.totalAprobado > 0 ? "text-emerald-400" : "text-red-400"
                                        }`}
                                      >
                                        {formatCurrency(
                                          u.totalAprobado > 0 ? u.totalAprobado : u.totalRechazado || u.totalMonto
                                        )}
                                      </div>
                                    </div>

                                    <div className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-neutral-300">
                                      {isUserExpanded ? (
                                        <ChevronUp className="w-4 h-4" />
                                      ) : (
                                        <ChevronDown className="w-4 h-4" />
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Tabla histórica limpia y detallada */}
                                {isUserExpanded && (
                                  <div className="px-4 pb-4 sm:px-5 sm:pb-5">
                                    <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/40">
                                      <table className="w-full text-left text-xs">
                                        <thead className="bg-white/[0.04] border-b border-white/10 text-[10px] uppercase tracking-wider text-neutral-400">
                                          <tr>
                                            <th className="p-2.5 pl-3.5 whitespace-nowrap">N° OS</th>
                                            <th className="p-2.5 whitespace-nowrap">Fecha</th>
                                            <th className="p-2.5">Motivo y Tarea Realizada</th>
                                            <th className="p-2.5 text-right whitespace-nowrap">Monto</th>
                                            <th className="p-2.5">Resolución</th>
                                            <th className="p-2.5 text-center whitespace-nowrap">Evidencia</th>
                                            <th className="p-2.5 pr-3 text-right whitespace-nowrap">Acción</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-white/5">
                                          {u.shifts.map((s) => (
                                            <tr key={s.id} className="hover:bg-white/[0.03] transition-colors">
                                              <td className="p-2.5 pl-3.5 whitespace-nowrap font-mono font-bold text-brand-yellow">
                                                {(s as any).numeroOS || "-"}
                                              </td>
                                              <td className="p-2.5 whitespace-nowrap font-mono text-neutral-300">
                                                {formatDate(s.fecha)}
                                              </td>
                                              <td className="p-2.5 min-w-[200px]">
                                                <div className="font-bold text-white">
                                                  {s.titulo || TIPO_LABELS[s.tipo] || s.tipo}
                                                </div>
                                                {s.descripcion && (
                                                  <div className="text-[11px] text-neutral-400 mt-0.5 leading-snug">
                                                    {s.descripcion}
                                                  </div>
                                                )}
                                              </td>
                                              <td className="p-2.5 text-right whitespace-nowrap font-mono font-black text-white">
                                                {formatCurrency(s.monto)}
                                              </td>
                                              <td className="p-2.5 min-w-[170px]">
                                                {s.status === ShiftStatus.APROBADO && (
                                                  <div className="space-y-0.5">
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                                                      <CheckCircle2 className="w-3 h-3" /> Aprobada
                                                    </span>
                                                    {(s.aprobadoPor || s.fechaRevision) && (
                                                      <div className="text-[10px] text-neutral-400">
                                                        {s.aprobadoPor ? `Por ${s.aprobadoPor}` : ""}
                                                        {s.fechaRevision ? ` · ${formatDate(s.fechaRevision)}` : ""}
                                                      </div>
                                                    )}
                                                  </div>
                                                )}
                                                {s.status === ShiftStatus.RECHAZADO && (
                                                  <div className="space-y-0.5">
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 border border-red-500/30 text-[10px] font-bold">
                                                      <XCircle className="w-3 h-3" /> Desaprobada
                                                    </span>
                                                    {(s.aprobadoPor || s.fechaRevision) && (
                                                      <div className="text-[10px] text-neutral-400">
                                                        {s.aprobadoPor ? `Por ${s.aprobadoPor}` : ""}
                                                        {s.fechaRevision ? ` · ${formatDate(s.fechaRevision)}` : ""}
                                                      </div>
                                                    )}
                                                    {s.motivoRechazo && (
                                                      <div className="text-[10px] text-red-300/90 leading-snug">
                                                        Motivo: {s.motivoRechazo}
                                                      </div>
                                                    )}
                                                  </div>
                                                )}
                                                {s.status === ShiftStatus.PENDIENTE && (
                                                  <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                                                      <Clock className="w-3 h-3" /> Sin resolver (+2m)
                                                    </span>
                                                    <button
                                                      type="button"
                                                      onClick={() => handleApprove(s.id)}
                                                      title="Aprobar esta jornada"
                                                      className="p-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300"
                                                    >
                                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                      type="button"
                                                      onClick={() => handleOpenRejectModal(s.id)}
                                                      title="Desaprobar esta jornada"
                                                      className="p-1 rounded bg-red-500/20 hover:bg-red-500/35 text-red-300"
                                                    >
                                                      <XCircle className="w-3.5 h-3.5" />
                                                    </button>
                                                  </div>
                                                )}
                                              </td>
                                              <td className="p-2.5 text-center whitespace-nowrap">
                                                {s.comprobanteUrl ? (
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      const evidences = u.shifts
                                                        .filter((sh) => sh.comprobanteUrl)
                                                        .map((sh) => ({
                                                          shiftId: sh.id,
                                                          url: sh.comprobanteUrl!,
                                                          titulo: sh.titulo,
                                                          fecha: sh.fecha,
                                                          monto: sh.monto,
                                                          numeroOS: (sh as any).numeroOS,
                                                          descripcion: sh.descripcion,
                                                        }));
                                                      const currentIdx = Math.max(
                                                        0,
                                                        evidences.findIndex((e) => e.shiftId === s.id)
                                                      );
                                                      handleOpenEvidence({
                                                        url: s.comprobanteUrl!,
                                                        titulo: s.titulo,
                                                        tecnico: `${u.apellido} ${u.nombre}`,
                                                        sector: u.sector,
                                                        fecha: s.fecha,
                                                        monto: s.monto,
                                                        numeroOS: (s as any).numeroOS,
                                                        descripcion: s.descripcion,
                                                        allEvidences: evidences.length > 1 ? evidences : undefined,
                                                        currentIndex: currentIdx,
                                                      });
                                                    }}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[11px] font-bold transition-colors cursor-pointer"
                                                  >
                                                    <Eye className="w-3 h-3" />
                                                    <span>Ver</span>
                                                  </button>
                                                ) : (
                                                  <span className="text-neutral-600">-</span>
                                                )}
                                              </td>
                                              <td className="p-2.5 pr-3 text-right whitespace-nowrap">
                                                <button
                                                  type="button"
                                                  onClick={() => handleDeleteShift(s.id, s.titulo)}
                                                  title="Eliminar registro del historial"
                                                  className="p-1.5 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                                                >
                                                  <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: GESTIÓN DE STAFF (WHITELIST / LISTA BLANCA)       */}
        {/* ======================================================== */}
        {activeTab === "STAFF" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-md">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-brand-yellow" />
                  <span>Personal Autorizado de Staff</span>
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  Solo los integrantes activos en esta lista blanca pueden entrar al panel confidencial de jornadas.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <Link
                  href="/control-updr-admin/staff"
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-xs transition-colors border border-white/10"
                >
                  <Users className="w-4 h-4 text-brand-yellow" />
                  <span>Alta por Email y Gestión Rápida</span>
                </Link>

                <button
                  onClick={() => {
                    setMemberFormError(null);
                    setIsMemberModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand-yellow to-yellow-500 text-black font-bold text-xs transition-all hover:scale-[1.02] shadow-md shadow-brand-yellow/20"
                >
                  <UserPlus className="w-4 h-4 stroke-[3]" />
                  <span>Agregar Miembro de Staff</span>
                </button>
              </div>
            </div>

            {/* Barra de Búsqueda y Filtros de Miembros */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-5 backdrop-blur-md space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-white/10">
                <div className="flex items-center gap-2 text-xs font-bold text-brand-yellow uppercase tracking-wider">
                  <Filter className="w-4 h-4" />
                  <span>Buscador y Filtros de Personal</span>
                </div>
                <div className="text-xs text-neutral-400">
                  Mostrando <span className="font-bold text-white">{filteredMembers.length}</span> de{" "}
                  <span className="font-bold text-white">{members.length}</span> miembros
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                {/* Buscador de Texto */}
                <div className="sm:col-span-2">
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-neutral-400 mb-1">
                    Buscar por Nombre, Mail, CUIT, DNI, Teléfono...
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Ej: Matias, alagastino@..., 20387..., Sonido..."
                      value={memberSearchQuery}
                      onChange={(e) => setMemberSearchQuery(e.target.value)}
                      className="w-full bg-black/40 border border-white/15 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-brand-yellow"
                    />
                    <Search className="w-4 h-4 text-neutral-400 absolute left-2.5 top-2.5" />
                    {memberSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setMemberSearchQuery("")}
                        className="absolute right-2.5 top-2.5 text-neutral-400 hover:text-white"
                        title="Borrar búsqueda"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Filtro Sector */}
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-neutral-400 mb-1">
                    Sector
                  </label>
                  <select
                    value={memberFilterSector}
                    onChange={(e) => setMemberFilterSector(e.target.value as StaffSector | "TODOS")}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow"
                  >
                    <option value="TODOS">Todos los sectores</option>
                    {SECTORS.map((sec) => (
                      <option key={sec.value} value={sec.value} className="bg-neutral-900">
                        {sec.icon} {sec.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Filtro Estado */}
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-neutral-400 mb-1">
                    Estado de Acceso
                  </label>
                  <select
                    value={memberFilterStatus}
                    onChange={(e) => setMemberFilterStatus(e.target.value as "TODOS" | "ACTIVO" | "BLOQUEADO")}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow font-semibold"
                  >
                    <option value="TODOS">Todos los estados</option>
                    <option value="ACTIVO" className="bg-neutral-900 text-emerald-300">
                      🟢 Solo Habilitados
                    </option>
                    <option value="BLOQUEADO" className="bg-neutral-900 text-red-300">
                      🔴 Solo Bloqueados
                    </option>
                  </select>
                </div>
              </div>
            </div>

            {/* Tabla de Miembros */}
            <div className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden backdrop-blur-md">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-black/40 border-b border-white/10 uppercase tracking-wider text-[11px] text-neutral-400 font-semibold">
                    <tr>
                      <th className="p-3.5 pl-4">Persona</th>
                      <th className="p-3.5">Email (Acceso)</th>
                      <th className="p-3.5">Sector</th>
                      <th className="p-3.5">Rol</th>
                      <th className="p-3.5">Datos Fiscales / CBU</th>
                      <th className="p-3.5 text-right">Aprobado Acum.</th>
                      <th className="p-3.5 text-center">Estado Acceso</th>
                      <th className="p-3.5 text-center pr-4">Habilitar / Deshabilitar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredMembers.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-neutral-400">
                          <Users className="w-8 h-8 text-neutral-600 mx-auto mb-2" />
                          <p className="font-semibold text-sm text-neutral-300">
                            No se encontraron miembros de staff
                          </p>
                          <p className="text-xs text-neutral-500 mt-1">
                            Probá ajustando el término de búsqueda o limpiando los filtros.
                          </p>
                          {(memberSearchQuery ||
                            memberFilterSector !== "TODOS" ||
                            memberFilterStatus !== "TODOS") && (
                            <button
                              type="button"
                              onClick={() => {
                                setMemberSearchQuery("");
                                setMemberFilterSector("TODOS");
                                setMemberFilterStatus("TODOS");
                              }}
                              className="mt-3 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white font-semibold transition-colors"
                            >
                              Limpiar filtros
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredMembers.map((m) => {
                        const secInfo = SECTORS.find((s) => s.value === m.sector);
                        return (
                          <tr key={m.id} className="hover:bg-white/5 transition-colors">
                            <td className="p-3.5 pl-4 whitespace-nowrap">
                              <div className="font-bold text-white text-sm">
                                {m.nombre} {m.apellido}
                              </div>
                              <div className="text-[11px] text-neutral-500">
                                {m.user
                                  ? `Usuario vinculado: @${m.user.username}`
                                  : "Esperando primer login con email"}
                              </div>
                            </td>

                            <td className="p-3.5 whitespace-nowrap font-mono text-neutral-300">
                              {m.email}
                            </td>

                            <td className="p-3.5 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[11px] font-medium text-neutral-300">
                                <span>{secInfo?.icon || "⚡"}</span>
                                <span>{secInfo?.label || m.sector}</span>
                              </span>
                            </td>

                            <td className="p-3.5 whitespace-nowrap">
                              {m.rol === StaffRole.ADMIN_PAGOS ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-brand-yellow border border-brand-yellow/30 text-[10px] font-bold">
                                  👑 Admin Pagos
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 text-neutral-400 border border-white/10 text-[10px]">
                                  Staff
                                </span>
                              )}
                            </td>

                            <td className="p-3.5 whitespace-nowrap font-mono text-[11px] text-neutral-300">
                              {m.cuitCuil && (
                                <div>
                                  CUIT: <span className="text-white font-semibold">{m.cuitCuil}</span>
                                </div>
                              )}
                              {(m.user as any)?.dni &&
                                (!m.cuitCuil || !m.cuitCuil.includes((m.user as any).dni)) && (
                                  <div className="text-neutral-400">
                                    DNI: <span className="text-white">{(m.user as any).dni}</span>
                                  </div>
                                )}
                              {!m.cuitCuil && !(m.user as any)?.dni && <div>CUIT/DNI: -</div>}
                              <div className="text-emerald-400">
                                Tel: {m.telefono || (m.user as any)?.celular || "-"}
                              </div>
                              {m.cbuAlias && (
                                <div className="text-neutral-400">CBU: {m.cbuAlias}</div>
                              )}
                            </td>

                            <td className="p-3.5 whitespace-nowrap text-right font-black text-emerald-400 text-sm">
                              {formatCurrency(m.stats.totalAprobado)}
                            </td>

                            <td className="p-3.5 whitespace-nowrap text-center">
                              {m.activo ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold">
                                  <UserCheck className="w-3.5 h-3.5" /> Habilitado
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/30 text-[11px] font-bold">
                                  <UserX className="w-3.5 h-3.5" /> Bloqueado
                                </span>
                              )}
                            </td>

                            <td className="p-3.5 whitespace-nowrap text-center pr-4">
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  onClick={() => handleToggleMemberActive(m.id, m.activo)}
                                  className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors ${
                                    m.activo
                                      ? "bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30"
                                      : "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                                  }`}
                                >
                                  {m.activo ? "Pausar" : "Activar"}
                                </button>
                                <button
                                  onClick={() => handleDeleteStaffMember(m.id, `${m.nombre} ${m.apellido}`)}
                                  className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 transition-colors"
                                  title="Borrar miembro del staff"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 3: TARIFARIO BASE CONFIGURABLE                       */}
        {/* ======================================================== */}
        {activeTab === "TARIFAS" && (
          <div className="space-y-6">
            <div className="bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-md">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-brand-yellow" />
                <span>Tarifario Base de Jornadas Extras</span>
              </h2>
              <p className="text-xs text-neutral-400 mt-1">
                Estos montos se autocompletan automáticamente cuando un técnico o productor de cada sector carga una jornada. Podés modificarlos en cualquier momento sin tocar código.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {SECTORS.map((sec) => {
                const sectorRates = rates.filter((r) => r.sector === sec.value);
                return (
                  <div key={sec.value} className="bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-md space-y-4">
                    <div className="flex items-center gap-2 pb-3 border-b border-white/10">
                      <span className="text-xl">{sec.icon}</span>
                      <h3 className="font-bold text-white text-sm">{sec.label}</h3>
                    </div>

                    <div className="space-y-3">
                      {(["UPDR", "TXLM", "LA_BANDURRIA", "UPDF"] as ShiftType[]).map((tipo) => {
                        const currentRate = sectorRates.find((r) => r.tipo === tipo)?.monto ?? 0;
                        return (
                          <div key={tipo} className="flex items-center justify-between gap-3 text-xs">
                            <span className="text-neutral-300 font-medium">{TIPO_LABELS[tipo]}:</span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-brand-yellow">
                                {formatCurrency(currentRate)}
                              </span>
                              <button
                                onClick={() => {
                                  const nuevo = prompt(`Nuevo monto para ${sec.label} - ${TIPO_LABELS[tipo]}:`, currentRate.toString());
                                  if (nuevo !== null && !isNaN(Number(nuevo)) && Number(nuevo) >= 0) {
                                    handleSaveRate(sec.value, tipo, Number(nuevo));
                                  }
                                }}
                                className="p-1 rounded hover:bg-white/10 text-neutral-400 hover:text-white"
                                title="Editar tarifa"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* MODAL PARA DESAPROBAR / RECHAZAR CON MOTIVO */}
      {rejectingShiftIds.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0b1329] border border-red-500/30 rounded-3xl p-6 sm:p-8 max-w-md w-full max-h-[90vh] overflow-y-auto relative shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/30">
                <XCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Desaprobar Solicitud / Jornada</h3>
                <p className="text-xs text-neutral-400">
                  {rejectingShiftIds.length > 1
                    ? `Se desaprobarán ${rejectingShiftIds.length} jornadas de la solicitud`
                    : "Indica el motivo para que el técnico lo visualice"}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1.5">
                Motivo del rechazo
              </label>
              <textarea
                rows={3}
                placeholder="Ej: Fecha no coincide, no autorizada por producción, duplicada, etc."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full bg-black/40 border border-white/15 rounded-xl px-4 py-2.5 text-white text-xs focus:outline-none focus:border-red-400 placeholder:text-neutral-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setRejectingShiftIds([])}
                className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="px-5 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold text-xs transition-all shadow-md"
              >
                Confirmar Desaprobación
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PARA AGREGAR MIEMBRO DE STAFF */}
      {isMemberModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0b1329] border border-white/15 rounded-3xl p-6 sm:p-8 max-w-lg w-full max-h-[90vh] overflow-y-auto relative shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-brand-yellow/10 border border-brand-yellow/30 text-brand-yellow">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Nuevo Miembro de Staff</h3>
                  <p className="text-xs text-neutral-400">Autorizar acceso a carga de jornadas</p>
                </div>
              </div>
              <button
                onClick={() => setIsMemberModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateMember} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1">
                    Nombre
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Martín"
                    value={newMemberNombre}
                    onChange={(e) => setNewMemberNombre(e.target.value)}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-brand-yellow"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1">
                    Apellido
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: González"
                    value={newMemberApellido}
                    onChange={(e) => setNewMemberApellido(e.target.value)}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-brand-yellow"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1">
                  Email (Con el que iniciará sesión)
                </label>
                <input
                  type="email"
                  required
                  placeholder="ejemplo@gmail.com"
                  value={newMemberEmail}
                  onChange={(e) => setNewMemberEmail(e.target.value)}
                  className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-brand-yellow font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1">
                    Sector
                  </label>
                  <select
                    value={newMemberSector}
                    onChange={(e) => setNewMemberSector(e.target.value as StaffSector)}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow"
                  >
                    {SECTORS.map((s) => (
                      <option key={s.value} value={s.value} className="bg-neutral-900">
                        {s.icon} {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1">
                    Rol en el sistema
                  </label>
                  <select
                    value={newMemberRol}
                    onChange={(e) => setNewMemberRol(e.target.value as StaffRole)}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow"
                  >
                    <option value={StaffRole.STAFF} className="bg-neutral-900">
                      Staff (Solo carga sus jornadas)
                    </option>
                    <option value={StaffRole.ADMIN_PAGOS} className="bg-neutral-900 text-brand-yellow font-bold">
                      Admin Pagos (Aprueba y liquida)
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1">
                    DNI o CUIT (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="20-xxxxxxxx-x o DNI"
                    value={newMemberCuit}
                    onChange={(e) => setNewMemberCuit(e.target.value)}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-brand-yellow font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1">
                    NUM TELÉFONO (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="11-xxxx-xxxx"
                    value={newMemberTelefono}
                    onChange={(e) => setNewMemberTelefono(e.target.value)}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-brand-yellow font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1">
                    CBU / Alias (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="mi.alias.mp"
                    value={newMemberCbu}
                    onChange={(e) => setNewMemberCbu(e.target.value)}
                    className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-white text-xs focus:outline-none focus:border-brand-yellow font-mono"
                  />
                </div>
              </div>

              {memberFormError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                  {memberFormError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsMemberModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingMember}
                  className="px-6 py-2 rounded-xl bg-gradient-to-r from-brand-yellow to-yellow-500 text-black font-bold text-xs transition-all hover:scale-[1.02] shadow-md shadow-brand-yellow/20 disabled:opacity-50"
                >
                  {savingMember ? "Guardando..." : "Dar de Alta"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PARA EXPORTAR A EXCEL POR MES */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0b1329] border border-emerald-500/30 rounded-3xl p-6 sm:p-8 max-w-md w-full max-h-[90vh] overflow-y-auto relative shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Exportar a Excel por Mes</h3>
                  <p className="text-xs text-neutral-400">Generá la planilla de liquidación</p>
                </div>
              </div>
              <button
                onClick={() => setIsExportModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              {/* Selector de Mes y Año */}
              <div>
                <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1">
                  Período a liquidar
                </label>
                <div className="flex gap-2">
                  <select
                    value={exportMonth}
                    onChange={(e) => setExportMonth(e.target.value === "TODOS" ? "TODOS" : Number(e.target.value))}
                    className="flex-1 bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow font-semibold"
                  >
                    <option value="TODOS" className="bg-neutral-900">
                      {exportYear <= 2026 ? `Período ${exportYear} (Nov - Dic)` : `Período ${exportYear}`}
                    </option>
                    {getAvailableMonths(exportYear).map((m) => (
                      <option key={m.value} value={m.value} className="bg-neutral-900">
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={exportYear}
                    onChange={(e) => {
                      const y = Number(e.target.value);
                      setExportYear(y);
                      if (y <= 2026 && exportMonth !== "TODOS" && exportMonth < 11) {
                        setExportMonth(11);
                      }
                    }}
                    className="w-24 bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow font-semibold"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y} className="bg-neutral-900">
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Selector de Sector */}
              <div>
                <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1">
                  Sector
                </label>
                <select
                  value={exportSector}
                  onChange={(e) => setExportSector(e.target.value as StaffSector | "TODOS")}
                  className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow"
                >
                  <option value="TODOS">Todos los sectores (General)</option>
                  {SECTORS.map((s) => (
                    <option key={s.value} value={s.value} className="bg-neutral-900">
                      {s.icon} {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Selector de Estado */}
              <div>
                <label className="block text-xs uppercase tracking-wider font-bold text-neutral-300 mb-1">
                  Estado de las Jornadas
                </label>
                <select
                  value={exportStatus}
                  onChange={(e) => setExportStatus(e.target.value as ShiftStatus | "TODOS")}
                  className="w-full bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-yellow font-semibold"
                >
                  <option value="TODOS" className="bg-neutral-900 text-white">
                    Todas las solicitudes y jornadas (Aprobadas, Pendientes y Rechazadas)
                  </option>
                  <option value={ShiftStatus.APROBADO} className="bg-neutral-900 text-emerald-300">
                    🟢 Solo Aprobadas (Listas para pagar)
                  </option>
                  <option value={ShiftStatus.PENDIENTE} className="bg-neutral-900 text-amber-300">
                    🟡 Solo Pendientes
                  </option>
                  <option value={ShiftStatus.RECHAZADO} className="bg-neutral-900 text-red-300">
                    🔴 Solo Rechazadas / Desaprobadas
                  </option>
                </select>
              </div>

              {/* Info de formato */}
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-[11px] text-neutral-300 space-y-1">
                <p className="font-semibold text-emerald-400">📊 El archivo Excel contendrá 2 solapas:</p>
                <p>1. <strong>Detalle de Jornadas (Principal):</strong> Lista desglosada con cada solicitud/jornada fila por fila con N° OS, fecha, técnico, CUIT, monto y estado.</p>
                <p>2. <strong>Resumen por Persona:</strong> Consolidado con el total acumulado por técnico con CUIT y CBU/Alias.</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={executeExportToExcel}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-black font-bold text-xs transition-all shadow-md disabled:opacity-50 flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExporting ? "Generando planilla..." : "Descargar Excel (.xlsx)"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PARA PREVISUALIZAR EVIDENCIAS (FOTOS / PDFS) IN SITU */}
      {previewEvidence && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setPreviewEvidence(null)}
        >
          <div
            className="bg-[#0b1329] border border-cyan-500/30 rounded-3xl w-full max-w-5xl max-h-[94vh] flex flex-col shadow-2xl overflow-hidden relative"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header del Modal */}
            <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center text-cyan-400 shrink-0">
                  <Paperclip className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-white tracking-wide">
                      Evidencia de Jornada Extra
                    </h3>
                    {previewEvidence.numeroOS && (
                      <span className="text-[11px] font-mono text-brand-yellow bg-brand-yellow/10 border border-brand-yellow/30 px-2 py-0.5 rounded-full font-bold">
                        N° OS: {previewEvidence.numeroOS}
                      </span>
                    )}
                    {previewEvidence.monto != null && (
                      <span className="text-[11px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                        {formatCurrency(previewEvidence.monto)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-400 flex flex-wrap items-center gap-2 mt-0.5">
                    {previewEvidence.tecnico && (
                      <span className="text-white font-medium">{previewEvidence.tecnico}</span>
                    )}
                    {previewEvidence.sector && (
                      <span className="text-neutral-500">• {previewEvidence.sector}</span>
                    )}
                    {previewEvidence.titulo && (
                      <span className="text-neutral-500">• {previewEvidence.titulo}</span>
                    )}
                    {previewEvidence.fecha && (
                      <span className="text-neutral-500">• {formatDate(previewEvidence.fecha)}</span>
                    )}
                  </p>
                </div>
              </div>

              {/* Controles de visualización y navegación */}
              <div className="flex items-center gap-2">
                {/* Navegación si hay múltiples evidencias */}
                {previewEvidence.allEvidences && previewEvidence.allEvidences.length > 1 && (
                  <div className="flex items-center gap-1.5 bg-black/50 border border-white/10 rounded-xl px-2 py-1">
                    <button
                      type="button"
                      disabled={(previewEvidence.currentIndex ?? 0) <= 0}
                      onClick={handlePrevEvidence}
                      className="p-1 rounded text-neutral-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                      title="Evidencia anterior"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-[11px] font-mono text-neutral-300 px-1">
                      {(previewEvidence.currentIndex ?? 0) + 1} / {previewEvidence.allEvidences.length}
                    </span>
                    <button
                      type="button"
                      disabled={(previewEvidence.currentIndex ?? 0) >= previewEvidence.allEvidences.length - 1}
                      onClick={handleNextEvidence}
                      className="p-1 rounded text-neutral-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                      title="Siguiente evidencia"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Controles de Zoom y Rotación (solo para imágenes) */}
                {!isPdfUrl(previewEvidence.url) && !isOfficeOrRawDocUrl(previewEvidence.url) && (
                  <div className="hidden sm:flex items-center gap-1 bg-black/50 border border-white/10 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => setZoomLevel((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                      className="p-1.5 rounded-lg text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
                      title="Alejar (-)"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <span className="text-[11px] font-mono text-neutral-300 px-1 min-w-[3rem] text-center">
                      {Math.round(zoomLevel * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setZoomLevel((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                      className="p-1.5 rounded-lg text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
                      title="Acercar (+)"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <div className="w-px h-4 bg-white/10 mx-0.5" />
                    <button
                      type="button"
                      onClick={() => setIsRotated((r) => (r + 90) % 360)}
                      className="p-1.5 rounded-lg text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
                      title="Rotar 90°"
                    >
                      <RotateCw className="w-4 h-4" />
                    </button>
                    {(zoomLevel !== 1 || isRotated !== 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          setZoomLevel(1);
                          setIsRotated(0);
                        }}
                        className="px-2 py-1 text-[10px] rounded-lg text-brand-yellow hover:bg-brand-yellow/10 font-bold transition-colors"
                        title="Restablecer vista"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                )}

                {/* Abrir original en nueva pestaña como respaldo */}
                <a
                  href={previewEvidence.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-neutral-300 hover:text-white transition-colors"
                  title="Abrir archivo original en nueva pestaña"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>

                {/* Cerrar modal */}
                <button
                  type="button"
                  onClick={() => setPreviewEvidence(null)}
                  className="p-2 rounded-xl bg-white/5 hover:bg-red-500/20 border border-white/10 hover:border-red-500/30 text-neutral-400 hover:text-red-400 transition-colors"
                  title="Cerrar (Esc)"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Observaciones si las hay */}
            {previewEvidence.descripcion && (
              <div className="bg-black/30 border-b border-white/10 px-5 py-2.5 text-xs text-neutral-300 flex items-start gap-2">
                <span className="text-neutral-500 font-bold uppercase text-[10px] tracking-wider shrink-0 mt-0.5">
                  Tarea Realizada:
                </span>
                <span className="leading-relaxed">{previewEvidence.descripcion}</span>
              </div>
            )}

            {/* Cuerpo / Visor del archivo */}
            <div className="flex-1 overflow-auto bg-black/60 p-4 sm:p-6 flex items-center justify-center min-h-[350px]">
              {isPdfUrl(previewEvidence.url) ? (
                <div className="w-full h-[68vh] min-h-[450px] relative bg-neutral-900 rounded-2xl overflow-hidden flex flex-col border border-white/10">
                  <iframe
                    src={previewEvidence.url}
                    className="w-full h-full rounded-t-2xl bg-white"
                    title="Evidencia PDF"
                  />
                  <div className="p-2.5 bg-black/80 border-t border-white/10 text-center text-xs text-neutral-400">
                    ¿No visualizás correctamente el PDF en pantalla?{" "}
                    <a
                      href={previewEvidence.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-400 hover:underline font-bold inline-flex items-center gap-1"
                    >
                      <span>Abrir o descargar archivo</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ) : isOfficeOrRawDocUrl(previewEvidence.url) ? (
                <div className="w-full max-w-md mx-auto bg-neutral-950/90 border border-white/10 rounded-2xl p-8 text-center space-y-4">
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center text-cyan-400">
                    <FileText className="w-8 h-8" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-base font-bold text-white">Documento adjunto</h4>
                    <p className="text-xs text-neutral-400 break-all">
                      {decodeURIComponent(previewEvidence.url.split("/").pop()?.split("?")[0] || "Archivo adjunto")}
                    </p>
                    <p className="text-[11px] text-neutral-500 pt-1">
                      Los archivos de Word o Excel no tienen vista previa directa en el navegador. Podés abrirlo o descargarlo con el botón de abajo.
                    </p>
                  </div>
                  <a
                    href={previewEvidence.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs transition-all shadow-md"
                  >
                    <Download className="w-4 h-4" />
                    <span>Abrir / Descargar documento</span>
                  </a>
                </div>
              ) : (
                <div className="relative w-full h-[68vh] min-h-[450px] flex items-center justify-center overflow-auto p-2 bg-neutral-950/80 rounded-2xl border border-white/5 select-none">
                  <img
                    src={previewEvidence.url}
                    alt="Evidencia adjunta"
                    className="max-h-[65vh] max-w-full object-contain rounded-xl shadow-2xl transition-transform duration-200"
                    style={{
                      transform: `scale(${zoomLevel}) rotate(${isRotated}deg)`,
                      transformOrigin: "center center",
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMACIÓN PARA BORRAR TODAS LAS SOLICITUDES */}
      {isDeleteAllShiftsModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0b1329] border border-red-500/40 rounded-3xl p-6 sm:p-8 max-w-lg w-full relative shadow-2xl space-y-5 animate-in fade-in duration-200">
            <div className="flex items-center gap-3 text-red-400">
              <div className="p-3 rounded-2xl bg-red-500/15 border border-red-500/30">
                <AlertOctagon className="w-7 h-7 text-red-400" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">¿Borrar todas las solicitudes?</h3>
                <p className="text-xs text-neutral-400">Se requiere confirmación previa</p>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-neutral-300 leading-relaxed">
                Elegí el alcance de las solicitudes de jornadas que deseás eliminar de la base de datos:
              </p>

              <div className="space-y-2">
                <label
                  className={`flex items-start gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    deleteAllShiftsScope === "ALL"
                      ? "bg-red-500/10 border-red-500/40 text-white"
                      : "bg-white/5 border-white/10 text-neutral-400 hover:text-white"
                  }`}
                >
                  <input
                    type="radio"
                    name="deleteScope"
                    value="ALL"
                    checked={deleteAllShiftsScope === "ALL"}
                    onChange={() => setDeleteAllShiftsScope("ALL")}
                    className="mt-0.5 text-red-500 focus:ring-red-500"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-white">Borrar TODAS las solicitudes del sistema</div>
                    <div className="text-[11px] text-neutral-400 mt-0.5">
                      Elimina absolutamente todas las jornadas cargadas (pendientes, aprobadas y desaprobadas). Total:{" "}
                      {shiftsData.metrics.totalJornadas}
                    </div>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3 p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    deleteAllShiftsScope === "PENDING"
                      ? "bg-amber-500/10 border-amber-500/40 text-white"
                      : "bg-white/5 border-white/10 text-neutral-400 hover:text-white"
                  }`}
                >
                  <input
                    type="radio"
                    name="deleteScope"
                    value="PENDING"
                    checked={deleteAllShiftsScope === "PENDING"}
                    onChange={() => setDeleteAllShiftsScope("PENDING")}
                    className="mt-0.5 text-amber-500 focus:ring-amber-500"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-white">Borrar solo las solicitudes PENDIENTES</div>
                    <div className="text-[11px] text-neutral-400 mt-0.5">
                      Conserva las jornadas aprobadas y rechaza/elimina únicamente las pendientes de revisión (
                      {shiftsData.metrics.pendientesCount}).
                    </div>
                  </div>
                </label>
              </div>

              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-[11px] text-red-300">
                ⚠️ <strong>Atención:</strong> Las jornadas eliminadas se removerán permanentemente de la base de datos y no podrán recuperarse.
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setIsDeleteAllShiftsModalOpen(false)}
                disabled={isDeletingAllShifts}
                className="px-4 py-2 rounded-xl text-neutral-400 hover:text-white text-xs font-semibold transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteAllShifts}
                disabled={isDeletingAllShifts}
                className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition-colors shadow-lg shadow-red-600/30 flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isDeletingAllShifts ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Borrando solicitudes...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Confirmar y Borrar Solicitudes</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
