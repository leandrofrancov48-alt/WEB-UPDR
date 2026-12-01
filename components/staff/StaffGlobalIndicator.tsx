"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, ArrowRight, Bell } from "lucide-react";

export default function StaffGlobalIndicator() {
  const pathname = usePathname();
  const [isStaff, setIsStaff] = useState(false);
  const [sector, setSector] = useState<string | null>(null);
  const [isAdminPagos, setIsAdminPagos] = useState(false);
  const [needsCuit, setNeedsCuit] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function checkStaff() {
      try {
        const res = await fetch("/api/me");
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data.isStaff) {
          setIsStaff(true);
          setSector(data.staffSector);
          setIsAdminPagos(Boolean(data.isAdminPagos));
          setNeedsCuit(Boolean(data.needsCuit));
        } else if (isMounted) {
          setIsStaff(false);
          setNeedsCuit(false);
        }
      } catch (err) {
        // Silencioso
      }
    }

    checkStaff();
    return () => {
      isMounted = false;
    };
  }, [pathname]);

  // Si no es staff, no renderizamos absolutamente NADA
  if (!isStaff) return null;

  // Si ya está en la sección de staff o en el admin, no mostramos el botón flotante
  if (pathname?.startsWith("/staff") || pathname?.startsWith("/control-updr-admin")) {
    return null;
  }

  const showCuitAlert = needsCuit && !isAdminPagos;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 animate-fadeIn">
      <Link
        href={isAdminPagos ? "/control-updr-admin/jornadas" : "/staff"}
        className={`group inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-[#0b1329]/95 border font-bold text-xs transition-all duration-300 hover:scale-105 backdrop-blur-md ${
          showCuitAlert
            ? "border-amber-400 text-amber-300 shadow-[0_4px_25px_rgba(251,191,36,0.45)] hover:bg-amber-400 hover:text-black"
            : "border-brand-yellow/60 text-brand-yellow shadow-[0_4px_25px_rgba(232,212,63,0.3)] hover:bg-brand-yellow hover:text-black"
        }`}
        title={
          showCuitAlert
            ? "Acción requerida: ingresá tu CUIT para habilitar el Panel de Staff"
            : isAdminPagos
            ? "Acceso directo a la revisión y aprobación de jornadas extras"
            : "Acceso exclusivo a tu panel de jornadas y liquidaciones"
        }
      >
        <span className="flex h-2 w-2 relative">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
              showCuitAlert ? "bg-amber-400" : "bg-brand-yellow"
            }`}
          ></span>
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              showCuitAlert ? "bg-amber-400" : "bg-brand-yellow"
            }`}
          ></span>
        </span>
        {showCuitAlert ? (
          <Bell className="w-4 h-4 stroke-[2.5] animate-bounce" />
        ) : (
          <Briefcase className="w-4 h-4 stroke-[2.5]" />
        )}
        <span>{isAdminPagos ? "Staff Admin Extras" : "Solapa Staff"}</span>
        {showCuitAlert ? (
          <span className="text-[10px] font-mono uppercase bg-amber-500/25 group-hover:bg-black/20 text-amber-200 group-hover:text-black px-2 py-0.5 rounded-full font-bold transition-colors">
            Cargar CUIT
          </span>
        ) : isAdminPagos ? (
          <span className="hidden sm:inline text-[10px] font-mono uppercase bg-brand-yellow/20 text-brand-yellow px-2 py-0.5 rounded-full font-bold">
            👑 Admin
          </span>
        ) : sector ? (
          <span className="hidden sm:inline text-[10px] font-mono uppercase bg-brand-yellow/15 group-hover:bg-black/20 text-brand-yellow group-hover:text-black px-2 py-0.5 rounded-full transition-colors">
            {sector}
          </span>
        ) : null}
        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </div>
  );
}
