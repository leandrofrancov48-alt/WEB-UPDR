"use server";

import { prisma } from "@/lib/db";
import { requireStaffMember, requireStaffAdmin, getStaffContext } from "@/lib/staff-auth";
import { StaffSector, StaffRole, ShiftType, ShiftStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { syncMonthsFromDates, syncMonthShiftsToGoogleSheets } from "@/lib/google-sheets-sync";
import { hasValidCuit, normalizeCuitDigits } from "@/lib/cuit";

function getArgentinaDateParts(now = new Date()): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  return {
    year: Number(parts.find((p) => p.type === "year")?.value || now.getUTCFullYear()),
    month: Number(parts.find((p) => p.type === "month")?.value || now.getUTCMonth() + 1),
    day: Number(parts.find((p) => p.type === "day")?.value || now.getUTCDate()),
  };
}

function parseIsoDateStrict(fechaStr: string, contextLabel = ""): Date {
  if (!fechaStr || !/^\d{4}-\d{2}-\d{2}$/.test(fechaStr)) {
    throw new Error(`El formato de fecha es inválido${contextLabel}.`);
  }
  const [year, month, day] = fechaStr.split("-").map(Number);
  const fechaObj = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (
    isNaN(fechaObj.getTime()) ||
    fechaObj.getUTCFullYear() !== year ||
    fechaObj.getUTCMonth() !== month - 1 ||
    fechaObj.getUTCDate() !== day
  ) {
    throw new Error(`La fecha ingresada no es válida${contextLabel}.`);
  }
  return fechaObj;
}

// --- TARIFAS BASE POR DEFECTO (si no existen aún en DB) ---
const DEFAULT_RATES: Array<{ sector: StaffSector; tipo: ShiftType; monto: number }> = [
  // Sonido
  { sector: StaffSector.SONIDO, tipo: ShiftType.UPDR, monto: 85000 },
  { sector: StaffSector.SONIDO, tipo: ShiftType.TXLM, monto: 85000 },
  { sector: StaffSector.SONIDO, tipo: ShiftType.LA_BANDURRIA, monto: 85000 },
  { sector: StaffSector.SONIDO, tipo: ShiftType.UPDF, monto: 85000 },
  // Video
  { sector: StaffSector.VIDEO, tipo: ShiftType.UPDR, monto: 85000 },
  { sector: StaffSector.VIDEO, tipo: ShiftType.TXLM, monto: 85000 },
  { sector: StaffSector.VIDEO, tipo: ShiftType.LA_BANDURRIA, monto: 85000 },
  { sector: StaffSector.VIDEO, tipo: ShiftType.UPDF, monto: 85000 },
  // Producción
  { sector: StaffSector.PRODUCCION, tipo: ShiftType.UPDR, monto: 90000 },
  { sector: StaffSector.PRODUCCION, tipo: ShiftType.TXLM, monto: 90000 },
  { sector: StaffSector.PRODUCCION, tipo: ShiftType.LA_BANDURRIA, monto: 90000 },
  { sector: StaffSector.PRODUCCION, tipo: ShiftType.UPDF, monto: 90000 },
  // Iluminación
  { sector: StaffSector.ILUMINACION, tipo: ShiftType.UPDR, monto: 80000 },
  { sector: StaffSector.ILUMINACION, tipo: ShiftType.TXLM, monto: 80000 },
  { sector: StaffSector.ILUMINACION, tipo: ShiftType.LA_BANDURRIA, monto: 80000 },
  { sector: StaffSector.ILUMINACION, tipo: ShiftType.UPDF, monto: 80000 },
  // Stage
  { sector: StaffSector.STAGE, tipo: ShiftType.UPDR, monto: 75000 },
  { sector: StaffSector.STAGE, tipo: ShiftType.TXLM, monto: 75000 },
  { sector: StaffSector.STAGE, tipo: ShiftType.LA_BANDURRIA, monto: 75000 },
  { sector: StaffSector.STAGE, tipo: ShiftType.UPDF, monto: 75000 },
  // Otro
  { sector: StaffSector.OTRO, tipo: ShiftType.UPDR, monto: 80000 },
  { sector: StaffSector.OTRO, tipo: ShiftType.TXLM, monto: 80000 },
  { sector: StaffSector.OTRO, tipo: ShiftType.LA_BANDURRIA, monto: 80000 },
  { sector: StaffSector.OTRO, tipo: ShiftType.UPDF, monto: 80000 },
];

// ==========================================
// 1. TARIFAS
// ==========================================
export async function getStaffRates() {
  const ctx = await getStaffContext();
  if (!ctx.isStaff && !ctx.isAdminPagos) {
    throw new Error("UNAUTHORIZED");
  }

  let rates = await prisma.staffRate.findMany({
    orderBy: [{ sector: "asc" }, { tipo: "asc" }],
  });

  // Si aún no hay tarifas cargadas, sembramos las iniciales
  if (rates.length === 0) {
    for (const def of DEFAULT_RATES) {
      await prisma.staffRate.upsert({
        where: { sector_tipo: { sector: def.sector, tipo: def.tipo } },
        update: {},
        create: def,
      });
    }
    rates = await prisma.staffRate.findMany({
      orderBy: [{ sector: "asc" }, { tipo: "asc" }],
    });
  }

  return rates;
}

export async function updateStaffRate(sector: StaffSector, tipo: ShiftType, monto: number) {
  await requireStaffAdmin();

  const rate = await prisma.staffRate.upsert({
    where: { sector_tipo: { sector, tipo } },
    update: { monto },
    create: { sector, tipo, monto },
  });

  revalidatePath("/staff");
  revalidatePath("/control-updr-admin/jornadas");
  return rate;
}

// ==========================================
// 2. GESTIÓN DE MIEMBROS DE STAFF (ADMIN)
// ==========================================
export async function getStaffMembers(options?: {
  sector?: StaffSector;
  search?: string;
  activo?: boolean;
}) {
  await requireStaffAdmin();

  const where: any = {};
  if (options?.sector) where.sector = options.sector;
  if (typeof options?.activo === "boolean") where.activo = options.activo;

  if (options?.search?.trim()) {
    const q = options.search.trim();
    where.OR = [
      { nombre: { contains: q, mode: "insensitive" } },
      { apellido: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { cuitCuil: { contains: q, mode: "insensitive" } },
      { telefono: { contains: q, mode: "insensitive" } },
    ];
  }

  const members = await prisma.staffMember.findMany({
    where,
    include: {
      user: {
        select: {
          id: true,
          username: true,
          email: true,
          nombre: true,
          apellido: true,
          celular: true,
          dni: true,
        },
      },
      shifts: {
        select: {
          id: true,
          status: true,
          monto: true,
          fecha: true,
        },
      },
    },
    orderBy: [{ sector: "asc" }, { apellido: "asc" }, { nombre: "asc" }],
  });

  return members.map((m) => {
    const totalAprobado = m.shifts
      .filter((s) => s.status === ShiftStatus.APROBADO)
      .reduce((acc, s) => acc + s.monto, 0);

    const totalPendiente = m.shifts
      .filter((s) => s.status === ShiftStatus.PENDIENTE)
      .reduce((acc, s) => acc + s.monto, 0);

    return {
      ...m,
      stats: {
        totalAprobado,
        totalPendiente,
        totalJornadas: m.shifts.length,
      },
    };
  });
}

export async function createStaffMember(data: {
  nombre: string;
  apellido: string;
  email: string;
  sector: StaffSector;
  rol?: StaffRole;
  cuitCuil?: string;
  cbuAlias?: string;
  telefono?: string;
}) {
  await requireStaffAdmin();

  const cleanEmail = data.email.trim().toLowerCase();

  // Verificar si ya existe en la lista de staff
  const existing = await prisma.staffMember.findUnique({
    where: { email: cleanEmail },
  });
  if (existing) {
    throw new Error(`Ya existe un miembro del staff registrado con el email ${cleanEmail}`);
  }

  // Buscar si ya tiene usuario registrado en la web
  const existingUser = await prisma.user.findFirst({
    where: { email: { equals: cleanEmail, mode: "insensitive" } },
  });

  const member = await prisma.staffMember.create({
    data: {
      nombre: data.nombre.trim(),
      apellido: data.apellido.trim(),
      email: cleanEmail,
      sector: data.sector,
      rol: data.rol || StaffRole.STAFF,
      cuitCuil: data.cuitCuil?.trim() ? normalizeCuitDigits(data.cuitCuil) || data.cuitCuil.trim() : null,
      cbuAlias: data.cbuAlias?.trim() || null,
      telefono: data.telefono?.trim() || existingUser?.celular || null,
      userId: existingUser ? existingUser.id : null,
      activo: true,
    },
  });

  revalidatePath("/control-updr-admin/jornadas");
  revalidatePath("/staff");
  return member;
}

export async function updateStaffMember(
  id: string,
  data: {
    nombre?: string;
    apellido?: string;
    email?: string;
    sector?: StaffSector;
    rol?: StaffRole;
    cuitCuil?: string | null;
    cbuAlias?: string | null;
    telefono?: string | null;
    activo?: boolean;
  }
) {
  await requireStaffAdmin();

  const cleanData: any = { ...data };
  if (cleanData.email) cleanData.email = cleanData.email.trim().toLowerCase();
  if (cleanData.nombre) cleanData.nombre = cleanData.nombre.trim();
  if (cleanData.apellido) cleanData.apellido = cleanData.apellido.trim();
  if (cleanData.telefono !== undefined) cleanData.telefono = cleanData.telefono?.trim() || null;
  if (cleanData.cuitCuil !== undefined) {
    const trimmed = cleanData.cuitCuil?.trim() || "";
    cleanData.cuitCuil = trimmed ? normalizeCuitDigits(trimmed) || trimmed : null;
  }
  if (cleanData.cbuAlias !== undefined) cleanData.cbuAlias = cleanData.cbuAlias?.trim() || null;

  const updated = await prisma.staffMember.update({
    where: { id },
    data: cleanData,
  });

  // Si tiene jornadas cargadas, reflejar cambios de perfil (CUIT, nombre, sector, CBU, etc.) en Google Sheets
  try {
    const memberShifts = await prisma.staffShift.findMany({
      where: { staffMemberId: id },
      select: { fecha: true },
    });
    if (memberShifts.length > 0) {
      await syncMonthsFromDates(memberShifts.map((s) => s.fecha));
    }
  } catch (err) {
    console.error("[updateStaffMember] Error sincronizando Google Sheets:", err);
  }

  revalidatePath("/control-updr-admin/staff");
  revalidatePath("/control-updr-admin/jornadas");
  revalidatePath("/staff");
  return updated;
}

export async function toggleStaffMemberActive(id: string, activo: boolean) {
  await requireStaffAdmin();

  const updated = await prisma.staffMember.update({
    where: { id },
    data: { activo },
  });

  revalidatePath("/control-updr-admin/staff");
  revalidatePath("/control-updr-admin/jornadas");
  revalidatePath("/staff");
  return updated;
}

export async function deleteStaffMember(id: string) {
  await requireStaffAdmin();

  const member = await prisma.staffMember.findUnique({
    where: { id },
  });

  if (!member) {
    throw new Error("El miembro de staff no existe o ya fue eliminado.");
  }

  // Guardar las fechas de sus jornadas antes del borrado en cascada para limpiar Google Sheets
  const memberShifts = await prisma.staffShift.findMany({
    where: { staffMemberId: id },
    select: { fecha: true },
  });

  await prisma.staffMember.delete({
    where: { id },
  });

  if (memberShifts.length > 0) {
    try {
      await syncMonthsFromDates(memberShifts.map((s) => s.fecha));
    } catch (err) {
      console.error("[deleteStaffMember] Error sincronizando Google Sheets:", err);
    }
  }

  revalidatePath("/control-updr-admin/staff");
  revalidatePath("/control-updr-admin/jornadas");
  revalidatePath("/staff");

  return { success: true };
}

export async function addStaffMemberByEmail(data: {
  email: string;
  sector: StaffSector;
  rol?: StaffRole;
  nombre?: string;
  apellido?: string;
  cuitCuil?: string;
  cbuAlias?: string;
  telefono?: string;
}) {
  await requireStaffAdmin();

  const cleanEmail = data.email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    throw new Error("Por favor, ingresá un correo electrónico válido.");
  }

  // 1. Verificar si ya existe en StaffMember
  const existing = await prisma.staffMember.findUnique({
    where: { email: cleanEmail },
  });
  if (existing) {
    throw new Error(
      `Ya existe un registro de staff con el email "${cleanEmail}" (${existing.activo ? "Activo" : "Bloqueado / Inactivo"}).`
    );
  }

  // 2. Buscar si el usuario ya está registrado en la base de datos de la web
  const existingUser = await prisma.user.findFirst({
    where: { email: { equals: cleanEmail, mode: "insensitive" } },
  });

  const nombre = data.nombre?.trim() || existingUser?.nombre?.trim() || cleanEmail.split("@")[0];
  const apellido = data.apellido?.trim() || existingUser?.apellido?.trim() || "Staff";
  const telefono = data.telefono?.trim() || existingUser?.celular || null;
  const cuitCuil = data.cuitCuil?.trim() ? normalizeCuitDigits(data.cuitCuil) || data.cuitCuil.trim() : null;

  const member = await prisma.staffMember.create({
    data: {
      email: cleanEmail,
      nombre,
      apellido,
      sector: data.sector,
      rol: data.rol || StaffRole.STAFF,
      cuitCuil,
      cbuAlias: data.cbuAlias?.trim() || null,
      telefono,
      userId: existingUser ? existingUser.id : null,
      activo: true,
    },
  });

  revalidatePath("/control-updr-admin/staff");
  revalidatePath("/control-updr-admin/jornadas");
  revalidatePath("/staff");

  return member;
}

export async function searchRegisteredUsersForStaff(query: string) {
  await requireStaffAdmin();
  if (!query || query.trim().length < 2) return [];

  const q = query.trim();

  const users = await prisma.user.findMany({
    where: {
      OR: [
        { email: { contains: q, mode: "insensitive" } },
        { nombre: { contains: q, mode: "insensitive" } },
        { apellido: { contains: q, mode: "insensitive" } },
        { username: { contains: q, mode: "insensitive" } },
      ],
    },
    select: {
      id: true,
      email: true,
      nombre: true,
      apellido: true,
      celular: true,
      dni: true,
      username: true,
      staffMember: {
        select: {
          id: true,
          activo: true,
          sector: true,
        },
      },
    },
    take: 8,
  });

  return users;
}

// ==========================================
// 3. JORNADAS DEL STAFF (PORTAL TÉCNICO / MIEMBRO)
// ==========================================
export async function getMyStaffData(options?: { mes?: number; anio?: number }) {
  const { staffMember, user, isAdminPagos } = await requireStaffMember();

  const arNow = getArgentinaDateParts();
  const currentArYear = Math.max(2026, arNow.year);
  const anio = options?.anio ?? currentArYear;
  let mes = options?.mes ?? arNow.month; // 1-12 en horario de Argentina

  // A partir de noviembre de 2026
  if (anio <= 2026 && mes < 11) {
    mes = 11;
  }

  // Rango de fechas en UTC exacto (consistente con fecha almacenada a mediodía UTC)
  const startDate = new Date(Date.UTC(anio, mes - 1, 1, 0, 0, 0, 0));
  const endDate = new Date(Date.UTC(anio, mes, 0, 23, 59, 59, 999));

  const shifts = await prisma.staffShift.findMany({
    where: {
      staffMemberId: staffMember.id,
      fecha: {
        gte: startDate,
        lte: endDate,
      },
    },
    orderBy: { fecha: "desc" },
  });

  // Métricas del mes
  const totalAprobado = shifts
    .filter((s) => s.status === ShiftStatus.APROBADO)
    .reduce((acc, s) => acc + s.monto, 0);

  const totalPendiente = shifts
    .filter((s) => s.status === ShiftStatus.PENDIENTE)
    .reduce((acc, s) => acc + s.monto, 0);

  const totalRechazado = shifts
    .filter((s) => s.status === ShiftStatus.RECHAZADO)
    .reduce((acc, s) => acc + s.monto, 0);

  return {
    staffMember,
    user,
    isAdminPagos,
    shifts,
    mes,
    anio,
    stats: {
      totalAprobado,
      totalPendiente,
      totalRechazado,
      totalJornadas: shifts.length,
      aprobadasCount: shifts.filter((s) => s.status === ShiftStatus.APROBADO).length,
      pendientesCount: shifts.filter((s) => s.status === ShiftStatus.PENDIENTE).length,
      rechazadasCount: shifts.filter((s) => s.status === ShiftStatus.RECHAZADO).length,
    },
  };
}

const MOTIVO_LABELS: Record<ShiftType, string> = {
  [ShiftType.UPDR]: "UPDR",
  [ShiftType.TXLM]: "TXLM",
  [ShiftType.LA_BANDURRIA]: "LA BANDURRIA",
  [ShiftType.UPDF]: "UPDF",
};

export async function updateMyStaffCuit(cuitRaw: string) {
  const { staffMember } = await requireStaffMember();

  const digits = normalizeCuitDigits(cuitRaw);
  if (digits.length === 7 || digits.length === 8) {
    throw new Error(
      "Ingresaste un DNI. Por favor ingresá tu CUIT completo de 11 dígitos (ej: 20-12345678-9)."
    );
  }
  if (!hasValidCuit(digits)) {
    throw new Error(
      "El CUIT debe tener exactamente 11 dígitos numéricos válidos (ej: 20-12345678-9)."
    );
  }

  const updated = await prisma.staffMember.update({
    where: { id: staffMember.id },
    data: { cuitCuil: digits },
  });

  // Si ya tenía jornadas cargadas, actualizar su CUIT automáticamente en Google Sheets
  try {
    const existingShifts = await prisma.staffShift.findMany({
      where: { staffMemberId: staffMember.id },
      select: { fecha: true },
    });
    if (existingShifts.length > 0) {
      await syncMonthsFromDates(existingShifts.map((s) => s.fecha));
    }
  } catch (err) {
    console.error("[updateMyStaffCuit] Error sincronizando Google Sheets:", err);
  }

  revalidatePath("/staff");
  revalidatePath("/control-updr-admin/jornadas");
  revalidatePath("/control-updr-admin/staff");

  return { success: true, cuitCuil: updated.cuitCuil };
}

export async function createStaffShift(data: {
  fecha: string; // YYYY-MM-DD
  tipo: ShiftType;
  titulo?: string;
  canal?: string;
  descripcion?: string;
  monto: number;
  numeroOS?: string;
  numeroFactura?: string;
  comprobanteUrl?: string;
}) {
  const { staffMember } = await requireStaffMember();

  if (!hasValidCuit(staffMember.cuitCuil)) {
    throw new Error("Debés ingresar tu número de CUIT (11 dígitos) antes de cargar jornadas.");
  }

  if (!data.fecha) throw new Error("La fecha es obligatoria");
  if (data.fecha < "2026-11-01") {
    throw new Error("El sistema de registro de jornadas está habilitado a partir del 1 de Noviembre de 2026.");
  }
  const tituloFinal = data.titulo?.trim() || MOTIVO_LABELS[data.tipo] || String(data.tipo);
  if (typeof data.monto !== "number" || isNaN(data.monto) || data.monto <= 0) {
    throw new Error("El monto ingresado debe ser mayor a $0");
  }
  if (!data.descripcion || !data.descripcion.trim()) {
    throw new Error("El campo Tarea Realizada es obligatorio. Por favor detallá la tarea realizada.");
  }
  if (!data.comprobanteUrl || !data.comprobanteUrl.trim()) {
    throw new Error("La evidencia es obligatoria. Por favor adjuntá una foto, captura o PDF del presupuesto aprobado por el responsable.");
  }

  // Parsear fecha asegurando mediodía UTC para evitar desfases de zona horaria
  const fechaObj = parseIsoDateStrict(data.fecha);

  // Generar automáticamente el N° OS individual correlativo para cada jornada/solicitud
  let numeroOS = data.numeroOS?.trim();
  if (!numeroOS) {
    const allShiftsWithOS = await prisma.staffShift.findMany({
      where: { numeroOS: { not: null } },
      select: { numeroOS: true },
    });

    let maxNum = 0;
    for (const s of allShiftsWithOS) {
      if (!s.numeroOS) continue;
      const match = s.numeroOS.match(/\d+$/);
      if (match) {
        const n = parseInt(match[0], 10);
        if (n > maxNum) maxNum = n;
      }
    }

    const nextNum = maxNum + 1;
    numeroOS = `OS-${String(nextNum).padStart(4, "0")}`;
  }

  const shift = await prisma.staffShift.create({
    data: {
      staffMemberId: staffMember.id,
      fecha: fechaObj,
      tipo: data.tipo,
      titulo: tituloFinal,
      canal: data.canal?.trim() || null,
      descripcion: data.descripcion?.trim() || null,
      monto: data.monto,
      numeroOS,
      numeroFactura: data.numeroFactura?.trim() || null,
      comprobanteUrl: data.comprobanteUrl?.trim() || null,
      status: ShiftStatus.PENDIENTE,
    },
  });

  await syncMonthsFromDates([shift.fecha]);

  revalidatePath("/staff");
  revalidatePath("/control-updr-admin/jornadas");
  return shift;
}

export async function createStaffShiftsBatch(
  items: Array<{
    fecha: string; // YYYY-MM-DD
    tipo: ShiftType;
    titulo?: string;
    canal?: string;
    descripcion?: string;
    monto: number;
    comprobanteUrl?: string;
  }>
) {
  const { staffMember } = await requireStaffMember();

  if (!hasValidCuit(staffMember.cuitCuil)) {
    throw new Error("Debés ingresar tu número de CUIT (11 dígitos) antes de cargar jornadas.");
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Debés agregar al menos una jornada para registrar la solicitud.");
  }

  if (items.length > 31) {
    throw new Error("Podés cargar hasta 31 jornadas por solicitud.");
  }

  // Validar todas las jornadas antes de crear ninguna
  const prepared = items.map((data, idx) => {
    const label = items.length > 1 ? ` (Jornada #${idx + 1})` : "";
    if (!data.fecha) throw new Error(`La fecha es obligatoria${label}.`);
    if (data.fecha < "2026-11-01") {
      throw new Error(
        `El sistema de registro de jornadas está habilitado a partir del 1 de Noviembre de 2026${label}.`
      );
    }
    const tituloFinal = data.titulo?.trim() || MOTIVO_LABELS[data.tipo] || String(data.tipo);
    if (typeof data.monto !== "number" || isNaN(data.monto) || data.monto <= 0) {
      throw new Error(`El monto ingresado es inválido${label}.`);
    }
    if (!data.descripcion || !data.descripcion.trim()) {
      throw new Error(
        `El campo Tarea Realizada es obligatorio${label}. Por favor detallá la tarea realizada.`
      );
    }
    if (!data.comprobanteUrl || !data.comprobanteUrl.trim()) {
      throw new Error(
        `La evidencia es obligatoria${label}. Por favor adjuntá una foto, captura o PDF del presupuesto aprobado por el responsable.`
      );
    }

    const fechaObj = parseIsoDateStrict(data.fecha, label);

    return {
      fechaObj,
      tipo: data.tipo,
      titulo: tituloFinal,
      canal: data.canal?.trim() || null,
      descripcion: data.descripcion.trim(),
      monto: data.monto,
      comprobanteUrl: data.comprobanteUrl.trim(),
    };
  });

  // Calcular el próximo N° OS correlativo y asignar uno individual por cada jornada
  const allShiftsWithOS = await prisma.staffShift.findMany({
    where: { numeroOS: { not: null } },
    select: { numeroOS: true },
  });

  let maxNum = 0;
  for (const s of allShiftsWithOS) {
    if (!s.numeroOS) continue;
    const match = s.numeroOS.match(/\d+$/);
    if (match) {
      const n = parseInt(match[0], 10);
      if (n > maxNum) maxNum = n;
    }
  }

  const createdShifts = await prisma.$transaction(
    prepared.map((item, idx) => {
      const numeroOS = `OS-${String(maxNum + idx + 1).padStart(4, "0")}`;
      return prisma.staffShift.create({
        data: {
          staffMemberId: staffMember.id,
          fecha: item.fechaObj,
          tipo: item.tipo,
          titulo: item.titulo,
          canal: item.canal,
          descripcion: item.descripcion,
          monto: item.monto,
          numeroOS,
          numeroFactura: null,
          comprobanteUrl: item.comprobanteUrl,
          status: ShiftStatus.PENDIENTE,
        },
      });
    })
  );

  // Sincronizar en Google Sheets todos los meses afectados (una sola llamada por mes)
  await syncMonthsFromDates(createdShifts.map((s) => s.fecha));

  revalidatePath("/staff");
  revalidatePath("/control-updr-admin/jornadas");
  return createdShifts;
}

export async function deleteMyStaffShift(shiftId: string) {
  const { staffMember } = await requireStaffMember();

  const shift = await prisma.staffShift.findUnique({
    where: { id: shiftId },
  });

  if (!shift || shift.staffMemberId !== staffMember.id) {
    throw new Error("Jornada no encontrada");
  }

  if (shift.status !== ShiftStatus.PENDIENTE) {
    throw new Error("Solo puedes eliminar jornadas que aún se encuentren en estado Pendiente");
  }

  await prisma.staffShift.delete({ where: { id: shiftId } });
  await syncMonthsFromDates([shift.fecha]);

  revalidatePath("/staff");
  revalidatePath("/control-updr-admin/jornadas");
  return { success: true };
}

export async function adminDeleteStaffShift(shiftId: string) {
  await requireStaffAdmin();

  const deleted = await prisma.staffShift.delete({
    where: { id: shiftId },
  });
  await syncMonthsFromDates([deleted.fecha]);

  revalidatePath("/staff");
  revalidatePath("/control-updr-admin/jornadas");
  return deleted;
}

export async function adminDeleteStaffSolicitud(shiftIds: string[]) {
  await requireStaffAdmin();

  if (!shiftIds.length) return { count: 0 };

  const toDelete = await prisma.staffShift.findMany({
    where: { id: { in: shiftIds } },
    select: { fecha: true },
  });

  const res = await prisma.staffShift.deleteMany({
    where: { id: { in: shiftIds } },
  });

  await syncMonthsFromDates(toDelete.map((s) => s.fecha));

  revalidatePath("/staff");
  revalidatePath("/control-updr-admin/jornadas");
  return res;
}

export async function adminDeleteAllStaffShifts(options?: {
  status?: ShiftStatus | "TODOS";
}) {
  await requireStaffAdmin();

  const where: any = {};
  if (options?.status && options.status !== "TODOS") {
    where.status = options.status;
  }

  const toDelete = await prisma.staffShift.findMany({
    where,
    select: { fecha: true },
  });

  const res = await prisma.staffShift.deleteMany({
    where,
  });

  if (toDelete.length > 0) {
    try {
      await syncMonthsFromDates(toDelete.map((s) => s.fecha));
    } catch (e) {
      console.warn("Could not sync Google Sheets after deleting all shifts:", e);
    }
  }

  revalidatePath("/staff");
  revalidatePath("/control-updr-admin/jornadas");
  revalidatePath("/control-updr-admin/staff");

  return { success: true, count: res.count };
}

// ==========================================
// 4. PANEL DE CONTROL DE PAGOS Y APROBACIONES (ADMIN)
// ==========================================
export async function getAdminShiftsOverview(options?: {
  sector?: StaffSector | "TODOS";
  staffMemberId?: string | "TODOS";
  tipo?: ShiftType | "TODOS";
  status?: ShiftStatus | "TODOS";
  mes?: number | "TODOS";
  anio?: number;
  search?: string;
}) {
  const ctx = await requireStaffAdmin();

  const arNow = getArgentinaDateParts();
  const currentArYear = Math.max(2026, arNow.year);
  const anio = options?.anio ?? currentArYear;

  const baseWhere: any = {};

  if (options?.sector && options.sector !== "TODOS") {
    baseWhere.staffMember = { sector: options.sector };
  }

  if (options?.staffMemberId && options.staffMemberId !== "TODOS") {
    baseWhere.staffMemberId = options.staffMemberId;
  }

  if (options?.tipo && options.tipo !== "TODOS") {
    baseWhere.tipo = options.tipo;
  }

  // Filtro por fecha / mes en UTC exacto (consistente con fecha almacenada a mediodía UTC)
  if (options?.mes && options.mes !== "TODOS") {
    const mesNum = Number(options.mes);
    const startDate = new Date(Date.UTC(anio, mesNum - 1, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(anio, mesNum, 0, 23, 59, 59, 999));
    baseWhere.fecha = { gte: startDate, lte: endDate };
  } else if (anio) {
    const startMonth = anio <= 2026 ? 10 : 0; // Noviembre (index 10) para 2026
    const startDate = new Date(Date.UTC(anio, startMonth, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(anio, 11, 31, 23, 59, 59, 999));
    baseWhere.fecha = { gte: startDate, lte: endDate };
  }

  if (options?.search?.trim()) {
    const q = options.search.trim();
    baseWhere.OR = [
      { titulo: { contains: q, mode: "insensitive" } },
      { descripcion: { contains: q, mode: "insensitive" } },
      { numeroFactura: { contains: q, mode: "insensitive" } },
      { numeroOS: { contains: q, mode: "insensitive" } },
      { staffMember: { nombre: { contains: q, mode: "insensitive" } } },
      { staffMember: { apellido: { contains: q, mode: "insensitive" } } },
      { staffMember: { email: { contains: q, mode: "insensitive" } } },
      { staffMember: { cuitCuil: { contains: q, mode: "insensitive" } } },
      { staffMember: { telefono: { contains: q, mode: "insensitive" } } },
      { staffMember: { user: { dni: { contains: q, mode: "insensitive" } } } },
      { staffMember: { user: { celular: { contains: q, mode: "insensitive" } } } },
    ];
  }

  // Consultar todas las jornadas del período para calcular métricas globales y conteos reales por estado
  const allShifts = await prisma.staffShift.findMany({
    where: baseWhere,
    include: {
      staffMember: {
        select: {
          id: true,
          nombre: true,
          apellido: true,
          email: true,
          sector: true,
          cuitCuil: true,
          cbuAlias: true,
          telefono: true,
          user: {
            select: {
              id: true,
              dni: true,
              celular: true,
              birthDate: true,
            },
          },
        },
      },
    },
    orderBy: [{ fecha: "desc" }, { createdAt: "desc" }],
  });

  // Métricas agregadas globales del período
  let totalAprobado = 0;
  let totalPendiente = 0;
  let totalRechazado = 0;

  const sectorBreakdown: Record<StaffSector, { count: number; totalAprobado: number; totalPendiente: number }> = {
    [StaffSector.VIDEO]: { count: 0, totalAprobado: 0, totalPendiente: 0 },
    [StaffSector.SONIDO]: { count: 0, totalAprobado: 0, totalPendiente: 0 },
    [StaffSector.PRODUCCION]: { count: 0, totalAprobado: 0, totalPendiente: 0 },
    [StaffSector.ILUMINACION]: { count: 0, totalAprobado: 0, totalPendiente: 0 },
    [StaffSector.STAGE]: { count: 0, totalAprobado: 0, totalPendiente: 0 },
    [StaffSector.OTRO]: { count: 0, totalAprobado: 0, totalPendiente: 0 },
  };

  const tipoBreakdown: Record<ShiftType, { count: number; totalAprobado: number; totalPendiente: number }> = {
    [ShiftType.UPDR]: { count: 0, totalAprobado: 0, totalPendiente: 0 },
    [ShiftType.TXLM]: { count: 0, totalAprobado: 0, totalPendiente: 0 },
    [ShiftType.LA_BANDURRIA]: { count: 0, totalAprobado: 0, totalPendiente: 0 },
    [ShiftType.UPDF]: { count: 0, totalAprobado: 0, totalPendiente: 0 },
  };

  for (const s of allShifts) {
    if (s.status === ShiftStatus.APROBADO) {
      totalAprobado += s.monto;
      if (sectorBreakdown[s.staffMember.sector]) {
        sectorBreakdown[s.staffMember.sector].totalAprobado += s.monto;
      }
      if (tipoBreakdown[s.tipo]) {
        tipoBreakdown[s.tipo].totalAprobado += s.monto;
      }
    } else if (s.status === ShiftStatus.PENDIENTE) {
      totalPendiente += s.monto;
      if (sectorBreakdown[s.staffMember.sector]) {
        sectorBreakdown[s.staffMember.sector].totalPendiente += s.monto;
      }
      if (tipoBreakdown[s.tipo]) {
        tipoBreakdown[s.tipo].totalPendiente += s.monto;
      }
    } else if (s.status === ShiftStatus.RECHAZADO) {
      totalRechazado += s.monto;
    }

    if (sectorBreakdown[s.staffMember.sector]) {
      sectorBreakdown[s.staffMember.sector].count += 1;
    }
    if (tipoBreakdown[s.tipo]) {
      tipoBreakdown[s.tipo].count += 1;
    }
  }

  const pendientesCount = allShifts.filter((s) => s.status === ShiftStatus.PENDIENTE).length;
  const aprobadasCount = allShifts.filter((s) => s.status === ShiftStatus.APROBADO).length;
  const rechazadasCount = allShifts.filter((s) => s.status === ShiftStatus.RECHAZADO).length;

  // Filtrar jornadas a retornar según el estado seleccionado (o todas si es TODOS)
  const returnedShifts =
    options?.status && options.status !== "TODOS"
      ? allShifts.filter((s) => s.status === options.status)
      : allShifts;

  return {
    shifts: returnedShifts,
    metrics: {
      totalAprobado,
      totalPendiente,
      totalRechazado,
      totalJornadas: allShifts.length,
      pendientesCount,
      aprobadasCount,
      rechazadasCount,
    },
    sectorBreakdown,
    tipoBreakdown,
  };
}

export async function reviewStaffShift(
  shiftId: string,
  status: ShiftStatus,
  motivoRechazo?: string
) {
  const ctx = await requireStaffAdmin();

  const reviewerName = ctx.user
    ? `${ctx.user.nombre} ${ctx.user.apellido}`.trim()
    : "Admin Pagos";

  const updated = await prisma.staffShift.update({
    where: { id: shiftId },
    data: {
      status,
      motivoRechazo: status === ShiftStatus.RECHAZADO ? motivoRechazo?.trim() || "No especificado" : null,
      aprobadoPor: reviewerName,
      fechaRevision: new Date(),
    },
  });

  await syncMonthsFromDates([updated.fecha]);

  revalidatePath("/control-updr-admin/jornadas");
  revalidatePath("/staff");
  return updated;
}

export async function batchReviewStaffShifts(
  shiftIds: string[],
  status: ShiftStatus,
  motivoRechazo?: string
) {
  const ctx = await requireStaffAdmin();

  if (!shiftIds.length) return { count: 0 };

  const reviewerName = ctx.user
    ? `${ctx.user.nombre} ${ctx.user.apellido}`.trim()
    : "Admin Pagos";

  const res = await prisma.staffShift.updateMany({
    where: { id: { in: shiftIds } },
    data: {
      status,
      motivoRechazo: status === ShiftStatus.RECHAZADO ? motivoRechazo?.trim() || "No especificado" : null,
      aprobadoPor: reviewerName,
      fechaRevision: new Date(),
    },
  });

  const updatedShifts = await prisma.staffShift.findMany({
    where: { id: { in: shiftIds } },
    select: { fecha: true },
  });
  await syncMonthsFromDates(updatedShifts.map((s) => s.fecha));

  revalidatePath("/control-updr-admin/jornadas");
  revalidatePath("/staff");
  return res;
}

export async function syncAdminGoogleSheets(mes: number | "TODOS", anio: number): Promise<{
  synced: boolean;
  reason?: string;
  count?: number;
  syncedMonths?: number[];
}> {
  await requireStaffAdmin();

  if (mes !== "TODOS") {
    const res = await syncMonthShiftsToGoogleSheets(mes, anio);
    return { ...res, syncedMonths: res.synced ? [mes] : [] };
  }

  // Cuando está seleccionado todo el período del año, sincronizar todos los meses con jornadas de ese año
  const startMonth = anio <= 2026 ? 10 : 0; // Noviembre (index 10) para 2026
  const startDate = new Date(Date.UTC(anio, startMonth, 1, 0, 0, 0, 0));
  const endDate = new Date(Date.UTC(anio, 11, 31, 23, 59, 59, 999));

  const shifts = await prisma.staffShift.findMany({
    where: { fecha: { gte: startDate, lte: endDate } },
    select: { fecha: true },
  });

  const monthSet = new Set<number>();
  for (const s of shifts) {
    monthSet.add(s.fecha.getUTCMonth() + 1);
  }

  // Incluir el mes actual si corresponde al mismo año (y >= noviembre si es 2026)
  const now = new Date();
  const arParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  const arYear = Number(arParts.find((p) => p.type === "year")?.value || now.getFullYear());
  const arMonth = Number(arParts.find((p) => p.type === "month")?.value || now.getMonth() + 1);
  if (anio === arYear && (anio > 2026 || arMonth >= 11)) {
    monthSet.add(arMonth);
  }

  if (monthSet.size === 0) {
    monthSet.add(anio <= 2026 ? 11 : 1);
  }

  const monthsToSync = Array.from(monthSet).sort((a, b) => a - b);
  let totalCount = 0;
  const syncedMonths: number[] = [];

  for (const m of monthsToSync) {
    const res = await syncMonthShiftsToGoogleSheets(m, anio);
    if (!res.synced) {
      return { synced: false, reason: res.reason, count: totalCount, syncedMonths };
    }
    totalCount += res.count ?? 0;
    syncedMonths.push(m);
  }

  return { synced: true, count: totalCount, syncedMonths };
}

// ==========================================
// 5. JORNADAS PREVIAS (HISTORIAL AGRUPADO POR MES Y USUARIO)
// ==========================================
const MESES_NOMBRES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

export async function getAdminJornadasPrevias() {
  await requireStaffAdmin();

  // Criterio de archivo en Historial (Jornadas Previas):
  // 1) Todas las jornadas ya resueltas (APROBADO o RECHAZADO)
  // 2) Todas las jornadas de hace 2 meses o más (archivado automático bimestral)
  const arNow = getArgentinaDateParts();
  const currentMonthIndex = arNow.year * 12 + arNow.month;
  const archiveCutoff = new Date(Date.UTC(arNow.year, arNow.month - 2, 1, 0, 0, 0, 0));

  const allShifts = await prisma.staffShift.findMany({
    where: {
      OR: [
        { status: { in: [ShiftStatus.APROBADO, ShiftStatus.RECHAZADO] } },
        { fecha: { lt: archiveCutoff } },
      ],
    },
    include: {
      staffMember: {
        select: {
          id: true,
          nombre: true,
          apellido: true,
          email: true,
          telefono: true,
          cuitCuil: true,
          sector: true,
          cbuAlias: true,
          activo: true,
          user: {
            select: {
              dni: true,
              celular: true,
            },
          },
        },
      },
    },
    orderBy: [{ fecha: "desc" }, { createdAt: "desc" }],
  });

  const monthMap = new Map<string, {
    key: string;
    anio: number;
    mes: number;
    mesNombre: string;
    isArchivedByAge: boolean;
    totalMonto: number;
    totalAprobado: number;
    totalPendiente: number;
    totalRechazado: number;
    totalJornadas: number;
    aprobadasCount: number;
    rechazadasCount: number;
    pendientesCount: number;
    userMap: Map<string, {
      staffMemberId: string;
      nombre: string;
      apellido: string;
      email: string;
      dniCuit: string;
      telefono: string;
      sector: StaffSector;
      cbuAlias: string | null;
      totalMonto: number;
      totalAprobado: number;
      totalPendiente: number;
      totalRechazado: number;
      cantJornadas: number;
      aprobadasCount: number;
      rechazadasCount: number;
      pendientesCount: number;
      status: ShiftStatus;
      numerosOS: string[];
      facturas: string[];
      shifts: typeof allShifts;
    }>;
  }>();

  for (const s of allShifts) {
    const d = new Date(s.fecha);
    const anio = d.getUTCFullYear();
    const mes = d.getUTCMonth() + 1;
    const key = `${anio}-${String(mes).padStart(2, "0")}`;
    const isArchivedByAge = currentMonthIndex - (anio * 12 + mes) >= 2;

    if (!monthMap.has(key)) {
      monthMap.set(key, {
        key,
        anio,
        mes,
        mesNombre: MESES_NOMBRES[mes - 1] || `Mes ${mes}`,
        isArchivedByAge,
        totalMonto: 0,
        totalAprobado: 0,
        totalPendiente: 0,
        totalRechazado: 0,
        totalJornadas: 0,
        aprobadasCount: 0,
        rechazadasCount: 0,
        pendientesCount: 0,
        userMap: new Map(),
      });
    }

    const mGroup = monthMap.get(key)!;
    mGroup.totalMonto += s.monto;
    mGroup.totalJornadas += 1;
    if (s.status === ShiftStatus.APROBADO) {
      mGroup.totalAprobado += s.monto;
      mGroup.aprobadasCount += 1;
    } else if (s.status === ShiftStatus.PENDIENTE) {
      mGroup.totalPendiente += s.monto;
      mGroup.pendientesCount += 1;
    } else if (s.status === ShiftStatus.RECHAZADO) {
      mGroup.totalRechazado += s.monto;
      mGroup.rechazadasCount += 1;
    }

    const mem = s.staffMember;
    const dniCuit = mem.cuitCuil || (mem as any).user?.dni || "-";
    const telefono = (mem as any).telefono || (mem as any).user?.celular || "";

    if (!mGroup.userMap.has(mem.id)) {
      mGroup.userMap.set(mem.id, {
        staffMemberId: mem.id,
        nombre: mem.nombre,
        apellido: mem.apellido,
        email: mem.email,
        dniCuit,
        telefono,
        sector: mem.sector,
        cbuAlias: mem.cbuAlias || null,
        totalMonto: s.monto,
        totalAprobado: s.status === ShiftStatus.APROBADO ? s.monto : 0,
        totalPendiente: s.status === ShiftStatus.PENDIENTE ? s.monto : 0,
        totalRechazado: s.status === ShiftStatus.RECHAZADO ? s.monto : 0,
        cantJornadas: 1,
        aprobadasCount: s.status === ShiftStatus.APROBADO ? 1 : 0,
        rechazadasCount: s.status === ShiftStatus.RECHAZADO ? 1 : 0,
        pendientesCount: s.status === ShiftStatus.PENDIENTE ? 1 : 0,
        status: s.status,
        numerosOS: s.numeroOS ? [s.numeroOS] : [],
        facturas: s.numeroFactura ? [s.numeroFactura] : [],
        shifts: [s],
      });
    } else {
      const u = mGroup.userMap.get(mem.id)!;
      u.shifts.push(s);
      u.totalMonto += s.monto;
      if (s.status === ShiftStatus.APROBADO) {
        u.totalAprobado += s.monto;
        u.aprobadasCount += 1;
      } else if (s.status === ShiftStatus.PENDIENTE) {
        u.totalPendiente += s.monto;
        u.pendientesCount += 1;
      } else if (s.status === ShiftStatus.RECHAZADO) {
        u.totalRechazado += s.monto;
        u.rechazadasCount += 1;
      }
      u.cantJornadas += 1;
      if (s.numeroOS && !u.numerosOS.includes(s.numeroOS)) {
        u.numerosOS.push(s.numeroOS);
      }
      if (s.numeroFactura && !u.facturas.includes(s.numeroFactura)) {
        u.facturas.push(s.numeroFactura);
      }
    }
  }

  const result = Array.from(monthMap.values())
    .sort((a, b) => b.key.localeCompare(a.key))
    .map((mg) => {
      const usuarios = Array.from(mg.userMap.values()).map((u) => {
        const hasPending = u.shifts.some((s) => s.status === ShiftStatus.PENDIENTE);
        const allRejected = u.shifts.every((s) => s.status === ShiftStatus.RECHAZADO);
        let status: ShiftStatus = ShiftStatus.APROBADO;
        if (hasPending) status = ShiftStatus.PENDIENTE;
        else if (allRejected) status = ShiftStatus.RECHAZADO;
        else status = ShiftStatus.APROBADO;

        u.numerosOS.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

        return {
          ...u,
          status,
        };
      });

      usuarios.sort((a, b) => {
        const osA = a.numerosOS[0] || "ZZZZ";
        const osB = b.numerosOS[0] || "ZZZZ";
        return osA.localeCompare(osB, undefined, { numeric: true });
      });

      for (const u of usuarios) {
        u.shifts.sort((a, b) => {
          const osA = a.numeroOS || "ZZZZ";
          const osB = b.numeroOS || "ZZZZ";
          const cmp = osA.localeCompare(osB, undefined, { numeric: true });
          if (cmp !== 0) return cmp;
          return new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
        });
      }

      return {
        key: mg.key,
        anio: mg.anio,
        mes: mg.mes,
        mesNombre: mg.mesNombre,
        isArchivedByAge: mg.isArchivedByAge,
        totalMonto: mg.totalMonto,
        totalAprobado: mg.totalAprobado,
        totalPendiente: mg.totalPendiente,
        totalRechazado: mg.totalRechazado,
        totalJornadas: mg.totalJornadas,
        aprobadasCount: mg.aprobadasCount,
        rechazadasCount: mg.rechazadasCount,
        pendientesCount: mg.pendientesCount,
        usuarios,
      };
    });

  return result;
}

export async function updateStaffShiftFactura(shiftId: string, numeroFactura: string) {
  const { staffMember, isAdminPagos } = await requireStaffMember();

  const shift = await prisma.staffShift.findUnique({
    where: { id: shiftId },
  });
  if (!shift) throw new Error("Jornada no encontrada");

  if (!isAdminPagos && shift.staffMemberId !== staffMember.id) {
    throw new Error("No tienes permisos para editar esta factura");
  }

  const updated = await prisma.staffShift.update({
    where: { id: shiftId },
    data: {
      numeroFactura: numeroFactura.trim() || null,
    },
  });

  revalidatePath("/staff");
  revalidatePath("/control-updr-admin/jornadas");
  return updated;
}
