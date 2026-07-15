import React, { useEffect, useMemo, useRef, useState } from "react";

/**
 * Tablero interactivo SISVEA
 *
 * Archivos requeridos en public/data:
 * - sisvea_tablero_resumen.json
 * - catalogo_drogas.json
 * - sisvea_unidades_centinela.json
 *
 * Cambios incorporados:
 * - Tendencia mensual a ancho completo.
 * - Tendencia multiserie: "Todas" muestra todas las drogas.
 * - Distribución por grupo de edad a ancho completo.
 * - Ocupación, Escolaridad y Estado civil con diseño homologado.
 * - Barras sociodemográficas en #1B4965.
 * - Ocupación como total general, sin desglose por sexo.
 * - Indicadores por sexo conservados en bloque conjunto.
 * - Indicadores enlazados mediante claves canónicas internas.
 * - Urgencias funciona como sección independiente del filtro de sustancia.
 * - La sección de Urgencias tiene selección propia de entidad y unidad.
 * - Todas las unidades centinela permanecen disponibles aunque tengan 0 casos.
 */

const PALETTE = {
  guinda: "#691C32",
  verde: "#10312B",
  azul: "#1B4965",
  aqua: "#69B3B0",
  aquaDark: "#4B9B98",
  rojo: "#E94F5B",
  dorado: "#BC955C",
  bg: "#F8FAFA",
};

const TREND_COLORS = [
  "#1B4965",
  "#E94F5B",
  "#69B3B0",
  "#691C32",
  "#BC955C",
  "#7C3AED",
  "#2563EB",
  "#059669",
  "#EA580C",
  "#DB2777",
  "#475569",
  "#0F766E",
  "#A16207",
  "#9333EA",
  "#0891B2",
];

const PRODUCTOS = [
  {
    key: "droga_inicio",
    indicator: "Droga de inicio",
    label: "Droga de inicio",
  },
  {
    key: "droga_impacto",
    indicator: "Personas en rehabilitación",
    label: "Droga de impacto",
  },
  {
    key: "delitos",
    indicator: "Delitos cometidos bajo la influencia",
    label: "Delitos cometidos bajo la influencia",
  },
  {
    key: "consumo_habitual",
    indicator: "Consumo habitual",
    label: "Consumo habitual de la sustancia",
  },
  {
    key: "muertes",
    indicator: "Muertes bajo la influencia",
    label: "Muertes ocurridas bajo la influencia de la sustancia",
  },
];

function safeText(value, fallback = "No especificado") {
  if (value === null || value === undefined) return fallback;
  const text = String(value).trim();
  return text === "" ? fallback : text;
}

function fmtNumber(value) {
  return Number(value || 0).toLocaleString("es-MX");
}

function fmtPct(value) {
  return Number(value || 0).toLocaleString("es-MX", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function normalizeKey(value) {
  return safeText(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function matchFilter(row, filters) {
  return (
    safeText(row?.e) === filters.entidad &&
    safeText(row?.t) === filters.trimestre &&
    safeText(row?.m || "Todos") === filters.mes &&
    safeText(row?.s) === filters.sustancia
  );
}

function trendMatches(row, filters) {
  const entityOk = safeText(row?.e) === filters.entidad;
  const quarterOk = safeText(row?.t) === filters.trimestre;
  const substanceOk =
    filters.sustancia === "Todas" || safeText(row?.s) === filters.sustancia;

  return entityOk && quarterOk && substanceOk;
}

function findCatalogInfo(catalogo, sustancia) {
  const selected = safeText(sustancia);
  const selectedKey = normalizeKey(selected);
  const rows = Array.isArray(catalogo) ? catalogo : [];

  const item = rows.find((row) => {
    return (
      normalizeKey(row?.droga) === selectedKey ||
      normalizeKey(row?.titulo) === selectedKey
    );
  });

  return {
    titulo: safeText(item?.titulo || selected),
    descripcion: safeText(
      item?.descripcion,
      "Información disponible para la sustancia seleccionada."
    ),
  };
}

function FilterSelect({ label, value, onChange, children }) {
  return (
    <label className="flex min-w-[210px] flex-1 flex-col gap-1">
      <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm outline-none transition focus:border-[#69B3B0] focus:ring-2 focus:ring-[#69B3B0]/30"
      >
        {children}
      </select>
    </label>
  );
}

function SectionCard({ title, children, className = "" }) {
  return (
    <section
      className={`rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100 ${className}`}
    >
      <div className="mb-4">
        <h2 className="text-base font-black text-[#10312B]">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function EmptyState({ text }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm font-semibold text-slate-500">
      {text}
    </div>
  );
}

function SummaryCard({ label, value, helper }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-3xl font-black text-[#9ED9D6]">{value}</p>
      {helper && <p className="mt-1 text-xs text-slate-500">{helper}</p>}
    </div>
  );
}

function InfoPanel({ sustancia, catalogo }) {
  const isGeneral = sustancia === "Todas";

  if (isGeneral) {
    return (
      <section className="rounded-[2rem] bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <div className="grid gap-5 md:grid-cols-[230px_1fr] md:items-center">
          <div className="flex min-h-[165px] items-center justify-center rounded-[1.7rem] bg-[#F4FBFA]">
            <div className="grid h-28 w-28 place-items-center rounded-full bg-[#69B3B0]/20">
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-white text-2xl font-black text-[#10312B] shadow-sm">
                SISVEA
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-2xl font-black text-[#10312B]">SISVEA</h2>
            <p className="mt-3 max-w-4xl text-sm leading-7 text-slate-600">
              Sistema de Vigilancia Epidemiológica de las Adicciones.
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {[
                "Centros de tratamiento",
                "Tutelares",
                "SEMEFO",
                "Urgencias",
              ].map((item) => (
                <div
                  key={item}
                  className="rounded-2xl bg-[#F8FAFA] px-4 py-3 text-center text-xs font-black text-[#10312B] ring-1 ring-slate-100"
                >
                  {item}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  const info = findCatalogInfo(catalogo, sustancia);

  return (
    <section className="rounded-[2rem] bg-white p-6 shadow-sm ring-1 ring-slate-100">
      <p className="text-xs font-black uppercase tracking-[0.22em] text-[#691C32]">
        Sustancia seleccionada
      </p>
      <h2 className="mt-2 text-3xl font-black text-[#10312B]">{info.titulo}</h2>
      <p className="mt-4 max-w-5xl text-sm leading-7 text-slate-600">
        {info.descripcion}
      </p>
    </section>
  );
}

function AgeBarChart({ data }) {
  if (!data.length) {
    return <EmptyState text="No hay datos para los filtros seleccionados." />;
  }

  const max = Math.max(...data.map((item) => item.casos), 1);

  return (
    <div className="overflow-x-auto">
      <div className="flex h-[340px] min-w-[960px] items-end gap-5 border-b border-slate-200 px-4 pb-3">
        {data.map((item) => (
          <div
            key={item.grupo}
            className="flex min-w-[58px] flex-1 flex-col items-center justify-end gap-2"
          >
            <span className="text-[11px] font-semibold text-slate-500">
              {fmtNumber(item.casos)}
            </span>
            <div
              className="w-10 rounded-t-lg"
              style={{
                height: `${Math.max(8, (item.casos / max) * 250)}px`,
                background: PALETTE.aqua,
              }}
              title={`${item.grupo}: ${fmtNumber(item.casos)}`}
            />
            <span className="whitespace-nowrap text-[11px] text-slate-500">
              {item.grupo}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TrendMultiLineChart({ rows, selectedMonth }) {
  if (!rows.length) {
    return <EmptyState text="No hay datos para los filtros seleccionados." />;
  }

  const width = 1180;
  const height = 450;
  const pad = { top: 40, right: 38, bottom: 78, left: 78 };

  const periods = Array.from(
    new Map(
      rows
        .map((row) => ({
          ym: safeText(row.ym),
          label: safeText(row.et || `${row.mm} ${row.a}`),
          month: safeText(row.mm),
        }))
        .sort((a, b) => a.ym.localeCompare(b.ym))
        .map((item) => [item.ym, item])
    ).values()
  );

  const substances = [...new Set(rows.map((row) => safeText(row.s)))].sort(
    (a, b) => a.localeCompare(b, "es")
  );

  const valueMap = new Map(
    rows.map((row) => [`${safeText(row.s)}|${safeText(row.ym)}`, Number(row.c || 0)])
  );

  const series = substances.map((substance, index) => ({
    substance,
    color: TREND_COLORS[index % TREND_COLORS.length],
    values: periods.map((period) => ({
      ...period,
      casos: valueMap.get(`${substance}|${period.ym}`) || 0,
    })),
  }));

  const max = Math.max(
    ...series.flatMap((serie) => serie.values.map((item) => item.casos)),
    1
  );

  const x = (index) =>
    pad.left +
    (index * (width - pad.left - pad.right)) /
      Math.max(periods.length - 1, 1);

  const y = (value) =>
    pad.top + (height - pad.top - pad.bottom) * (1 - value / max);

  const selectedMonthName =
    selectedMonth === "Todos"
      ? ""
      : safeText(selectedMonth).replace(/^\d+\s*-\s*/, "");

  return (
    <div>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-[450px] min-w-[980px] w-full"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const value = max * tick;
            return (
              <g key={`grid-${tick}`}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={y(value)}
                  y2={y(value)}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
                <text
                  x={pad.left - 14}
                  y={y(value) + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#64748B"
                >
                  {fmtNumber(Math.round(value))}
                </text>
              </g>
            );
          })}

          {series.map((serie) => {
            const line = serie.values
              .map(
                (item, index) =>
                  `${index === 0 ? "M" : "L"} ${x(index)} ${y(item.casos)}`
              )
              .join(" ");

            return (
              <g key={serie.substance}>
                <path
                  d={line}
                  fill="none"
                  stroke={serie.color}
                  strokeWidth={series.length === 1 ? "4" : "2.4"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {serie.values.map((item, index) => {
                  const highlighted =
                    selectedMonthName &&
                    normalizeKey(item.month) === normalizeKey(selectedMonthName);

                  return (
                    <circle
                      key={`${serie.substance}-${item.ym}`}
                      cx={x(index)}
                      cy={y(item.casos)}
                      r={highlighted ? 6 : series.length === 1 ? 4.5 : 3}
                      fill={serie.color}
                    >
                      <title>
                        {`${serie.substance} · ${item.label}: ${fmtNumber(item.casos)}`}
                      </title>
                    </circle>
                  );
                })}
              </g>
            );
          })}

          {periods.map((period, index) => (
            <text
              key={period.ym}
              x={x(index)}
              y={height - 35}
              textAnchor="middle"
              fontSize="11"
              fill="#64748B"
            >
              {period.label}
            </text>
          ))}
        </svg>
      </div>

      <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2">
        {series.map((serie) => (
          <span
            key={serie.substance}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600"
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ background: serie.color }}
            />
            {serie.substance}
          </span>
        ))}
      </div>
    </div>
  );
}

function HorizontalTotalBars({ data, labelKey }) {
  if (!data.length) {
    return <EmptyState text="No hay datos para los filtros seleccionados." />;
  }

  const max = Math.max(...data.map((item) => item.casos), 1);

  return (
    <div className="space-y-3">
      {data.map((item) => (
        <div
          key={item[labelKey]}
          className="grid grid-cols-[minmax(120px,170px)_1fr_58px] items-center gap-3"
        >
          <p className="text-right text-xs font-semibold leading-tight text-slate-500">
            {item[labelKey]}
          </p>

          <div className="h-4 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-4 rounded-full"
              style={{
                width: `${Math.max(1.5, (item.casos / max) * 100)}%`,
                background: PALETTE.azul,
              }}
            />
          </div>

          <p className="text-xs font-black text-slate-700">
            {fmtNumber(item.casos)}
          </p>
        </div>
      ))}
    </div>
  );
}

function ProductMiniChart({ item }) {
  const max = Math.max(item.pctHombres, item.pctMujeres, 1);

  return (
    <div className="flex min-h-[205px] flex-col justify-between rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
      <div>
        <p className="text-center text-sm font-black leading-tight text-[#10312B]">
          {item.label}
        </p>
        <p className="mt-1 text-center text-xs text-slate-500">
          N = {fmtNumber(item.total)}
        </p>
      </div>

      <div className="mt-4 flex h-[102px] items-end justify-center gap-6">
        <div className="flex flex-col items-center">
          <span className="mb-1 text-xs font-black text-slate-600">
            {fmtPct(item.pctHombres)}%
          </span>
          <div
            className="w-12 rounded-t-md"
            style={{
              height: `${Math.max(8, (item.pctHombres / max) * 78)}px`,
              background: PALETTE.aquaDark,
            }}
          />
        </div>

        <div className="flex flex-col items-center">
          <span className="mb-1 text-xs font-black text-slate-600">
            {fmtPct(item.pctMujeres)}%
          </span>
          <div
            className="w-12 rounded-t-md"
            style={{
              height: `${Math.max(8, (item.pctMujeres / max) * 78)}px`,
              background: PALETTE.rojo,
            }}
          />
        </div>
      </div>

      <div className="mt-3 flex justify-center gap-3 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <span
            className="h-2 w-2 rounded-sm"
            style={{ background: PALETTE.aquaDark }}
          />
          Hombres
        </span>
        <span className="inline-flex items-center gap-1">
          <span
            className="h-2 w-2 rounded-sm"
            style={{ background: PALETTE.rojo }}
          />
          Mujeres
        </span>
      </div>
    </div>
  );
}

function LesionSexChart({ data }) {
  if (!data.length) {
    return <EmptyState text="No hay casos para los filtros seleccionados." />;
  }

  const max = Math.max(...data.map((item) => item.porcentaje), 1);

  return (
    <div className="flex h-[225px] items-end justify-center gap-10">
      {data.map((item) => (
        <div key={item.sexo} className="flex flex-col items-center">
          <span className="mb-2 text-sm font-black text-slate-700">
            {fmtPct(item.porcentaje)}%
          </span>
          <div
            className="w-16 rounded-t-lg"
            style={{
              height: `${Math.max(10, (item.porcentaje / max) * 145)}px`,
              background:
                item.sexo === "Mujeres" ? PALETTE.rojo : PALETTE.aquaDark,
            }}
          />
          <span className="mt-2 text-xs font-semibold text-slate-500">
            {item.sexo}
          </span>
          <span className="text-[11px] text-slate-400">
            N = {fmtNumber(item.casos)}
          </span>
        </div>
      ))}
    </div>
  );
}

function LeafletCentinelaMap({ units, selectedId = "Todas las unidades" }) {
  const mapNodeRef = useRef(null);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    function ensureLeafletLoaded() {
      if (window.L) return Promise.resolve(window.L);

      if (!document.querySelector('link[data-leaflet-css="true"]')) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        link.setAttribute("data-leaflet-css", "true");
        document.head.appendChild(link);
      }

      if (window.__sisveaLeafletLoading) return window.__sisveaLeafletLoading;

      window.__sisveaLeafletLoading = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
        script.async = true;
        script.onload = () => resolve(window.L);
        script.onerror = reject;
        document.body.appendChild(script);
      });

      return window.__sisveaLeafletLoading;
    }

    ensureLeafletLoaded()
      .then((L) => {
        if (cancelled || !mapNodeRef.current) return;

        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove();
          mapInstanceRef.current = null;
        }

        const mappable = units.filter(
          (item) => Number.isFinite(item.lat) && Number.isFinite(item.lon)
        );

        const center = mappable.length
          ? [
              mappable.reduce((acc, item) => acc + item.lat, 0) / mappable.length,
              mappable.reduce((acc, item) => acc + item.lon, 0) / mappable.length,
            ]
          : [23.6, -102.5];

        const map = L.map(mapNodeRef.current, {
          zoomControl: true,
          scrollWheelZoom: true,
        }).setView(center, mappable.length === 1 ? 10 : 5);

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 18,
          attribution: "&copy; OpenStreetMap",
        }).addTo(map);

        const bounds = [];

        mappable.forEach((unit) => {
          const hasCases = unit.casos > 0;
          const isSelected =
            selectedId !== "Todas las unidades" &&
            safeText(unit.idu) === safeText(selectedId);

          const size = isSelected ? 24 : 18;

          const markerIcon = L.divIcon({
            className: "",
            html: `<div style="
              width:${size}px;
              height:${size}px;
              border-radius:50%;
              background:${isSelected ? "#691C32" : hasCases ? "#1B4965" : "#CBD5E1"};
              border:${isSelected ? 4 : 3}px solid ${isSelected ? "#BC955C" : hasCases ? "#10312B" : "#64748B"};
              box-shadow:0 2px 8px rgba(0,0,0,.30);
            "></div>`,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          });

          const marker = L.marker([unit.lat, unit.lon], {
            icon: markerIcon,
          }).addTo(map);

          marker.bindPopup(`
            <div style="font-family:Arial,sans-serif;min-width:220px">
              <strong>${unit.nombre}</strong><br/>
              <span>${unit.entidad}</span><br/>
              <span>${unit.tipologia || ""}</span><br/>
              <hr style="margin:7px 0"/>
              Casos en la selección: <strong>${fmtNumber(unit.casos)}</strong><br/>
              CLUES IMSS-Bienestar: <strong>${unit.cluesIMB || "Sin dato"}</strong>
            </div>
          `);

          bounds.push([unit.lat, unit.lon]);
        });

        if (bounds.length > 1) {
          map.fitBounds(bounds, { padding: [30, 30] });
        }

        mapInstanceRef.current = map;
      })
      .catch(() => {
        // El contenedor permanece visible si falla el CDN.
      });

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [units, selectedId]);

  return (
    <div className="relative h-[420px] w-full overflow-hidden rounded-2xl bg-slate-100">
      <div ref={mapNodeRef} className="h-full w-full" />
      {!units.some(
        (item) => Number.isFinite(item.lat) && Number.isFinite(item.lon)
      ) && (
        <div className="absolute inset-0 grid place-items-center text-sm font-semibold text-slate-500">
          No hay unidades con coordenadas para la selección.
        </div>
      )}
    </div>
  );
}

function UnitList({ units }) {
  if (!units.length) {
    return <EmptyState text="No hay unidades para la entidad seleccionada." />;
  }

  return (
    <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
      {units.map((unit) => (
        <div
          key={unit.idu}
          className="rounded-2xl border border-slate-100 bg-slate-50 p-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-black leading-tight text-[#10312B]">
                {unit.nombre}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {unit.entidad}
                {unit.tipologia ? ` · ${unit.tipologia}` : ""}
              </p>
            </div>
            <span
              className={`min-w-[54px] rounded-full px-3 py-1 text-center text-sm font-black ${
                unit.casos > 0
                  ? "bg-[#1B4965] text-white"
                  : "bg-slate-200 text-slate-600"
              }`}
            >
              {fmtNumber(unit.casos)}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

function buildUrgenciasIndependentData(
  summary,
  unidadesCatalogo,
  filters
) {
  const unidadRows = Array.isArray(summary?.urgenciasUnidad)
    ? summary.urgenciasUnidad
    : [];

  const sexoRows = Array.isArray(summary?.urgenciasUnidadSexo)
    ? summary.urgenciasUnidadSexo
    : [];

  const allUnits = Array.isArray(unidadesCatalogo)
    ? unidadesCatalogo
    : [];

  const entityUnits =
    filters.entidad === "Nacional"
      ? allUnits
      : allUnits.filter(
          (unit) =>
            normalizeKey(unit?.entidad) ===
            normalizeKey(filters.entidad)
        );

  const unitIds =
    filters.unidad === "Todas las unidades"
      ? new Set(
          entityUnits.map(
            (unit) =>
              safeText(
                unit.idu
              )
          )
        )
      : new Set([
          safeText(
            filters.unidad
          ),
        ]);

  const rowsForPeriod = unidadRows.filter(
    (row) =>
      safeText(row?.e) ===
        filters.entidad &&
      safeText(row?.t) ===
        filters.trimestre &&
      safeText(row?.m) ===
        filters.mes &&
      unitIds.has(
        safeText(
          row?.idu
        )
      )
  );

  const rowsSex = sexoRows.filter(
    (row) =>
      safeText(row?.e) ===
        filters.entidad &&
      safeText(row?.t) ===
        filters.trimestre &&
      safeText(row?.m) ===
        filters.mes &&
      unitIds.has(
        safeText(
          row?.idu
        )
      )
  );

  const countMap = new Map(
    rowsForPeriod.map(
      (row) => [
        safeText(
          row.idu
        ),
        Number(
          row.q ||
            0
        ),
      ]
    )
  );

  const mapUnits = entityUnits.map(
    (unit) => ({
      idu:
        safeText(
          unit.idu
        ),

      entidad:
        safeText(
          unit.entidad
        ),

      nombre:
        safeText(
          unit.nombre
        ),

      tipologia:
        safeText(
          unit.tipologia,
          ""
        ),

      cluesIMB:
        safeText(
          unit.cluesIMB,
          ""
        ),

      lat:
        unit.lat === null ||
        unit.lat === undefined
          ? NaN
          : Number(
              unit.lat
            ),

      lon:
        unit.lon === null ||
        unit.lon === undefined
          ? NaN
          : Number(
              unit.lon
            ),

      casos:
        countMap.get(
          safeText(
            unit.idu
          )
        ) ||
        0,
    })
  );

  const cuestionarios = rowsForPeriod.reduce(
    (
      sum,
      row
    ) =>
      sum +
      Number(
        row.q ||
          0
      ),
    0
  );

  const bajoEfectos = rowsForPeriod.reduce(
    (
      sum,
      row
    ) =>
      sum +
      Number(
        row.be ||
          0
      ),
    0
  );

  const lesionBajoEfectos = rowsForPeriod.reduce(
    (
      sum,
      row
    ) =>
      sum +
      Number(
        row.lbe ||
          0
      ),
    0
  );

  const sexoGrouped = new Map();

  rowsSex.forEach(
    (row) => {
      const sexo =
        safeText(
          row.sex
        );

      sexoGrouped.set(
        sexo,
        (
          sexoGrouped.get(
            sexo
          ) ||
          0
        ) +
          Number(
            row.c ||
              0
          )
      );
    }
  );

  const totalSexo = Array.from(
    sexoGrouped.values()
  ).reduce(
    (
      sum,
      value
    ) =>
      sum +
      value,
    0
  );

  const lesionSexo = Array.from(
    sexoGrouped.entries()
  ).map(
    ([
      sexo,
      casos,
    ]) => ({
      sexo,
      casos,
      porcentaje:
        totalSexo >
        0
          ? (
              casos /
              totalSexo
            ) *
            100
          : 0,
    })
  );

  const selectedUnit =
    filters.unidad ===
    "Todas las unidades"
      ? null
      : allUnits.find(
          (unit) =>
            safeText(
              unit.idu
            ) ===
            safeText(
              filters.unidad
            )
        );

  return {
    cuestionarios,
    bajoEfectos,
    lesionBajoEfectos,
    lesionSexo,
    mapUnits,
    totalUnidades:
      entityUnits.length,
    unidadesConReporte:
      mapUnits.filter(
        (unit) =>
          unit.casos >
          0
      ).length,
    unidadesSinReporte:
      mapUnits.filter(
        (unit) =>
          unit.casos ===
          0
      ).length,
    selectedUnit,
  };
}


function LoadingScreen() {
  return (
    <main className="min-h-screen bg-[#F8FAFA] p-6 text-slate-800">
      <div className="mx-auto max-w-3xl rounded-3xl bg-white p-8 shadow-sm ring-1 ring-slate-100">
        <h1 className="text-2xl font-black text-[#10312B]">
          Cargando tablero SISVEA
        </h1>
      </div>
    </main>
  );
}

function ErrorScreen({ message }) {
  return (
    <main className="min-h-screen bg-[#F8FAFA] p-6 text-slate-800">
      <div className="mx-auto max-w-3xl rounded-3xl bg-white p-8 shadow-sm ring-1 ring-red-100">
        <h1 className="text-2xl font-black text-red-700">
          No se pudo cargar el tablero
        </h1>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
      </div>
    </main>
  );
}

function buildDashboardData(summary, unidadesCatalogo, filters) {
  const tarjetas = Array.isArray(summary?.tarjetas) ? summary.tarjetas : [];
  const edadRows = Array.isArray(summary?.edad) ? summary.edad : [];
  const tendenciaRows = Array.isArray(summary?.tendencia) ? summary.tendencia : [];
  const ocupacionRows = Array.isArray(summary?.ocupacion) ? summary.ocupacion : [];
  const escolaridadRows = Array.isArray(summary?.escolaridad)
    ? summary.escolaridad
    : [];
  const estadoCivilRows = Array.isArray(summary?.estadoCivil)
    ? summary.estadoCivil
    : [];
  const indicadoresRows = Array.isArray(summary?.indicadores)
    ? summary.indicadores
    : [];
  const lesionRows = Array.isArray(summary?.lesionSexo) ? summary.lesionSexo : [];
  const unidadRows = Array.isArray(summary?.casosUnidad) ? summary.casosUnidad : [];

  const tarjeta = tarjetas.find((row) => matchFilter(row, filters));

  const resumen = {
    totalCasos: Number(tarjeta?.tc || 0),
    grupoEdadFrecuente: safeText(tarjeta?.gef, "Sin dato"),
    pctMasculino: Number(tarjeta?.pm || 0),
    embarazadas: Number(tarjeta?.emb || 0),
    bajoEfectos: Number(tarjeta?.be || 0),
  };

  const edad = edadRows
    .filter((row) => matchFilter(row, filters))
    .map((row) => ({
      grupo: safeText(row.g),
      orden: Number(row.o || 999),
      casos: Number(row.c || 0),
    }))
    .sort((a, b) => a.orden - b.orden);

  const tendencia = tendenciaRows.filter((row) => trendMatches(row, filters));

  const ocupacion = ocupacionRows
    .filter((row) => matchFilter(row, filters))
    .map((row) => ({
      ocupacion: safeText(row.ocu),
      casos: Number(row.c || 0),
    }))
    .sort((a, b) => b.casos - a.casos);

  const escolaridad = escolaridadRows
    .filter((row) => matchFilter(row, filters))
    .map((row) => ({
      escolaridad: safeText(row.esc),
      orden: Number(row.o || 999),
      casos: Number(row.c || 0),
    }))
    .sort((a, b) => a.orden - b.orden);

  const estadoCivil = estadoCivilRows
    .filter((row) => matchFilter(row, filters))
    .map((row) => ({
      estadoCivil: safeText(row.ec),
      casos: Number(row.c || 0),
    }))
    .sort((a, b) => b.casos - a.casos);

  const productos = PRODUCTOS.map((producto) => {
    const rows = indicadoresRows.filter((row) => {
      const sameFilters = matchFilter(row, filters);

      const sameIndicator =
        safeText(row.k, "") === producto.key ||
        normalizeKey(row.i) === normalizeKey(producto.indicator);

      return sameFilters && sameIndicator;
    });

    const hombres = rows
      .filter(
        (row) =>
          normalizeKey(row.sex) ===
          normalizeKey("Hombres")
      )
      .reduce(
        (sum, row) =>
          sum +
          Number(
            row.c ||
              0
          ),
        0
      );

    const mujeres = rows
      .filter(
        (row) =>
          normalizeKey(row.sex) ===
          normalizeKey("Mujeres")
      )
      .reduce(
        (sum, row) =>
          sum +
          Number(
            row.c ||
              0
          ),
        0
      );

    const total = hombres + mujeres;

    return {
      key: producto.key,
      producto: producto.indicator,
      label: producto.label,
      hombres,
      mujeres,
      total,
      pctHombres:
        total > 0
          ? (hombres / total) * 100
          : 0,
      pctMujeres:
        total > 0
          ? (mujeres / total) * 100
          : 0,
    };
  });

  const lesionSexo = lesionRows
    .filter((row) => matchFilter(row, filters))
    .map((row) => ({
      sexo: safeText(row.sex),
      casos: Number(row.c || 0),
      porcentaje: Number(row.p || 0),
    }));

  const unitCountMap = new Map(
    unidadRows
      .filter((row) => matchFilter(row, filters))
      .map((row) => [safeText(row.idu), Number(row.c || 0)])
  );

  const allUnits = Array.isArray(unidadesCatalogo) ? unidadesCatalogo : [];
  const unitsFiltered =
    filters.entidad === "Nacional"
      ? allUnits
      : allUnits.filter(
          (unit) =>
            normalizeKey(unit?.entidad) === normalizeKey(filters.entidad)
        );

  const unidades = unitsFiltered
    .map((unit) => ({
      idu: safeText(unit.idu),
      entidad: safeText(unit.entidad),
      nombre: safeText(unit.nombre),
      tipologia: safeText(unit.tipologia, ""),
      cluesIMB: safeText(unit.cluesIMB, ""),
      lat:
        unit.lat === null || unit.lat === undefined ? NaN : Number(unit.lat),
      lon:
        unit.lon === null || unit.lon === undefined ? NaN : Number(unit.lon),
      casos: unitCountMap.get(safeText(unit.idu)) || 0,
    }))
    .sort((a, b) => {
      if (b.casos !== a.casos) return b.casos - a.casos;
      return a.nombre.localeCompare(b.nombre, "es");
    });

  return {
    resumen,
    edad,
    tendencia,
    ocupacion,
    escolaridad,
    estadoCivil,
    productos,
    lesionSexo,
    unidades,
  };
}

export default function App() {
  const [entidad, setEntidad] = useState("Nacional");
  const [trimestre, setTrimestre] = useState("Acumulado");
  const [mes, setMes] = useState("Todos");
  const [sustancia, setSustancia] = useState("Todas");

  const [entidadUrg, setEntidadUrg] = useState("Nacional");
  const [unidadUrg, setUnidadUrg] = useState("Todas las unidades");

  const [summary, setSummary] = useState(null);
  const [catalogo, setCatalogo] = useState([]);
  const [unidadesCatalogo, setUnidadesCatalogo] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        setLoading(true);
        setLoadError("");

        const [summaryResponse, catalogoResponse, unidadesResponse] =
          await Promise.all([
            fetch("/data/sisvea_tablero_resumen.json"),
            fetch("/data/catalogo_drogas.json").catch(() => null),
            fetch("/data/sisvea_unidades_centinela.json"),
          ]);

        if (!summaryResponse.ok) {
          throw new Error(
            `HTTP ${summaryResponse.status}: no se encontró sisvea_tablero_resumen.json`
          );
        }

        if (!unidadesResponse.ok) {
          throw new Error(
            `HTTP ${unidadesResponse.status}: no se encontró sisvea_unidades_centinela.json`
          );
        }

        const summaryData = await summaryResponse.json();
        const unidadesData = await unidadesResponse.json();

        let catalogoData = [];
        if (catalogoResponse?.ok) {
          const rawCatalog = await catalogoResponse.json();
          catalogoData = Array.isArray(rawCatalog) ? rawCatalog : [];
        }

        if (active) {
          setSummary(summaryData);
          setCatalogo(catalogoData);
          setUnidadesCatalogo(
            Array.isArray(unidadesData?.unidades) ? unidadesData.unidades : []
          );
        }
      } catch (error) {
        console.error("Error al cargar datos SISVEA:", error);
        if (active) {
          setLoadError(error.message || "Error desconocido");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, []);

  const filtros = summary?.meta?.filtros || {};
  const entidades = Array.isArray(filtros.entidades)
    ? filtros.entidades
    : ["Nacional"];
  const trimestres = Array.isArray(filtros.trimestres)
    ? filtros.trimestres
    : ["Acumulado"];
  const meses = Array.isArray(filtros.meses) ? filtros.meses : ["Todos"];
  const sustancias = Array.isArray(filtros.sustancias)
    ? filtros.sustancias
    : ["Todas"];

  const filters = {
    entidad,
    trimestre,
    mes,
    sustancia,
  };

  const dashboard = useMemo(
    () => buildDashboardData(summary, unidadesCatalogo, filters),
    [summary, unidadesCatalogo, entidad, trimestre, mes, sustancia]
  );

  const entidadesUrgencias = useMemo(() => {
    const values = [
      ...new Set(
        unidadesCatalogo
          .map((unit) => safeText(unit?.entidad))
          .filter((value) => value !== "No especificado")
      ),
    ].sort((a, b) => a.localeCompare(b, "es"));

    return ["Nacional", ...values];
  }, [unidadesCatalogo]);

  const unidadesUrgencias = useMemo(() => {
    const rows =
      entidadUrg === "Nacional"
        ? unidadesCatalogo
        : unidadesCatalogo.filter(
            (unit) =>
              normalizeKey(unit?.entidad) ===
              normalizeKey(entidadUrg)
          );

    return rows
      .map((unit) => ({
        idu: safeText(unit?.idu),
        nombre: safeText(unit?.nombre),
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [unidadesCatalogo, entidadUrg]);

  function handleEntidadUrgChange(nextEntidad) {
    setEntidadUrg(nextEntidad);
    setUnidadUrg("Todas las unidades");
  }

  const urgenciasFilters = {
    entidad: entidadUrg,
    trimestre: "Acumulado",
    mes: "Todos",
    unidad: unidadUrg,
  };

  const urgencias = useMemo(
    () =>
      buildUrgenciasIndependentData(
        summary,
        unidadesCatalogo,
        urgenciasFilters
      ),
    [summary, unidadesCatalogo, entidadUrg, unidadUrg]
  );

  if (loading) return <LoadingScreen />;
  if (loadError) return <ErrorScreen message={loadError} />;

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#F8FAFA] text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-5 py-5">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.25em] text-[#691C32]">
              Tablero interactivo
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-[#10312B] md:text-4xl">
              SISVEA
            </h1>
            <p className="mt-1 text-sm font-semibold text-slate-600 md:text-base">
              Sistema de Vigilancia Epidemiológica de las Adicciones
            </p>
          </div>

          <div className="mt-5 grid gap-3 rounded-3xl bg-[#F8FAFA] p-4 ring-1 ring-slate-100 md:grid-cols-2 xl:grid-cols-4">
            <FilterSelect label="Entidad" value={entidad} onChange={setEntidad}>
              {entidades.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Trimestre"
              value={trimestre}
              onChange={setTrimestre}
            >
              {trimestres.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect label="Mes" value={mes} onChange={setMes}>
              {meses.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Sustancia"
              value={sustancia}
              onChange={setSustancia}
            >
              {sustancias.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </FilterSelect>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 px-5 py-6">
        <InfoPanel sustancia={sustancia} catalogo={catalogo} />

        <section className="grid gap-4 md:grid-cols-4">
          <SummaryCard
            label="Total de cuestionarios"
            value={fmtNumber(dashboard.resumen.totalCasos)}
          />
          <SummaryCard
            label="Grupo de edad más frecuente"
            value={dashboard.resumen.grupoEdadFrecuente}
          />
          <SummaryCard
            label="Sexo"
            value={`${fmtPct(dashboard.resumen.pctMasculino)}%`}
            helper="Porcentaje de personas registradas como hombre"
          />
          <SummaryCard
            label="Personas embarazadas"
            value={fmtNumber(dashboard.resumen.embarazadas)}
          />
        </section>

        {/* Tendencia mensual: ahora ocupa todo el ancho */}
        <SectionCard title="Tendencia mensual">
          <TrendMultiLineChart
            rows={dashboard.tendencia}
            selectedMonth={mes}
          />
        </SectionCard>

        {/* Grupo de edad: baja y conserva el mismo ancho que tendencia */}
        <SectionCard title="Distribución por grupo de edad">
          <AgeBarChart data={dashboard.edad} />
        </SectionCard>

        {/* Tres variables sociodemográficas homologadas */}
        <section className="grid gap-6 xl:grid-cols-3">
          <SectionCard title="Ocupación">
            <HorizontalTotalBars
              data={dashboard.ocupacion}
              labelKey="ocupacion"
            />
          </SectionCard>

          <SectionCard title="Escolaridad">
            <HorizontalTotalBars
              data={dashboard.escolaridad}
              labelKey="escolaridad"
            />
          </SectionCard>

          <SectionCard title="Estado civil">
            <HorizontalTotalBars
              data={dashboard.estadoCivil}
              labelKey="estadoCivil"
            />
          </SectionCard>
        </section>

        {/* Los cinco indicadores permanecen juntos */}
        <SectionCard title="Indicadores por sexo">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {dashboard.productos.slice(0, 3).map((item) => (
              <ProductMiniChart key={item.key} item={item} />
            ))}
          </div>

          <div className="mx-auto mt-4 grid max-w-4xl gap-4 md:grid-cols-2">
            {dashboard.productos.slice(3).map((item) => (
              <ProductMiniChart key={item.key} item={item} />
            ))}
          </div>
        </SectionCard>

        {/* Urgencias: sección independiente de Sustancia */}
        <section className="rounded-[2rem] bg-white p-5 shadow-sm ring-1 ring-slate-100">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-black text-[#10312B]">
              Unidades centinela del sistema: Servicios Médicos de Urgencias*
            </h2>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              *Sólo incluye información de establecimientos de salud pertenecientes a IMSS-Bienestar.
            </p>
          </div>

          <div className="mt-5 grid gap-3 rounded-3xl bg-[#F8FAFA] p-4 ring-1 ring-slate-100 md:grid-cols-2">
            <FilterSelect
              label="Entidad"
              value={entidadUrg}
              onChange={handleEntidadUrgChange}
            >
              {entidadesUrgencias.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </FilterSelect>

            <FilterSelect
              label="Unidad centinela"
              value={unidadUrg}
              onChange={setUnidadUrg}
            >
              <option value="Todas las unidades">
                Todas las unidades
              </option>

              {unidadesUrgencias.map((item) => (
                <option key={item.idu} value={item.idu}>
                  {item.nombre}
                </option>
              ))}
            </FilterSelect>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-4">
            <SummaryCard
              label="Número de cuestionarios realizados"
              value={fmtNumber(urgencias.cuestionarios)}
            />

            <SummaryCard
              label="Ingreso bajo efectos"
              value={fmtNumber(urgencias.bajoEfectos)}
            />

            <SummaryCard
              label="Lesión externa bajo el influjo"
              value={fmtNumber(urgencias.lesionBajoEfectos)}
            />

            <SummaryCard
              label="Unidades centinela"
              value={
                unidadUrg === "Todas las unidades"
                  ? fmtNumber(urgencias.totalUnidades)
                  : "1"
              }
              helper={
                unidadUrg === "Todas las unidades"
                  ? `${fmtNumber(urgencias.unidadesConReporte)} con reporte · ${fmtNumber(
                      urgencias.unidadesSinReporte
                    )} con 0 casos`
                  : safeText(
                      urgencias.selectedUnit?.nombre,
                      "Sin dato"
                    )
              }
            />
          </div>

          <div className="mt-6 grid min-w-0 gap-6 xl:grid-cols-[0.85fr_1.15fr]">
            <div className="min-w-0">
              <SectionCard title="Casos que ingresaron por lesión externa y que estaban bajo el influjo de alguna sustancia por sexo">
                <LesionSexChart data={urgencias.lesionSexo} />
              </SectionCard>
            </div>

            <div className="min-w-0">
              <SectionCard title="Mapa de unidades centinela">
                <LeafletCentinelaMap
                  units={urgencias.mapUnits}
                  selectedId={unidadUrg}
                />
              </SectionCard>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
