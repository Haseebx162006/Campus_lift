"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";

export interface MapPinItem {
  id: number;
  name: string;
  lat: number;
  lon: number;
  isCampus?: boolean;
}

export interface LeafletPinMapProps {
  center: [number, number];
  zoom?: number;
  selectedPoint?: { lat: number; lon: number } | null;
  pins?: MapPinItem[];
  routePoints?: Array<[number, number]>;
  radiusMeters?: number | null;
  onSelectPoint?: (lat: number, lon: number) => void;
  onSelectPin?: (pin: MapPinItem) => void;
  className?: string;
}

function makeDotIcon(color: string, borderColor = "#172a46", size = 14) {
  return L.divIcon({
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2.5px solid ${borderColor};box-shadow:0 2px 6px rgba(23,42,70,0.35);"></div>`,
  });
}

export default function LeafletPinMap({
  center,
  zoom = 12,
  selectedPoint,
  pins = [],
  routePoints = [],
  radiusMeters = null,
  onSelectPoint,
  onSelectPin,
  className = "h-[340px] w-full",
}: LeafletPinMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectPointRef = useRef(onSelectPoint);
  const onSelectPinRef = useRef(onSelectPin);

  useEffect(() => {
    onSelectPointRef.current = onSelectPoint;
    onSelectPinRef.current = onSelectPin;
  }, [onSelectPoint, onSelectPin]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      if (onSelectPointRef.current) {
        onSelectPointRef.current(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      }
    });

    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setView(center, mapRef.current.getZoom(), { animate: true });
  }, [center]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (routePoints.length >= 2) {
      const polyline = L.polyline(routePoints, {
        color: "#172a46",
        weight: 4,
        opacity: 0.85,
        dashArray: "8 6",
      }).addTo(group);
      mapRef.current?.fitBounds(polyline.getBounds(), { padding: [36, 36] });
    }

    for (const pin of pins) {
      const icon = pin.isCampus
        ? makeDotIcon("#1d7a46", "#ffffff", 16)
        : makeDotIcon("#2563a8", "#ffffff", 13);
      const marker = L.marker([pin.lat, pin.lon], { icon }).addTo(group);
      marker.bindTooltip(pin.name, { direction: "top", offset: [0, -8] });
      marker.on("click", () => {
        if (onSelectPinRef.current) {
          onSelectPinRef.current(pin);
        }
      });
    }

    if (selectedPoint) {
      if (radiusMeters && radiusMeters > 0) {
        L.circle([selectedPoint.lat, selectedPoint.lon], {
          radius: radiusMeters,
          color: "#2563a8",
          weight: 1.5,
          fillColor: "#2563a8",
          fillOpacity: 0.08,
        }).addTo(group);
      }

      const selectedIcon = makeDotIcon("#f7e64a", "#e04f5f", 18);
      L.marker([selectedPoint.lat, selectedPoint.lon], { icon: selectedIcon })
        .addTo(group)
        .bindTooltip("Selected point", { direction: "top", offset: [0, -10] });
    }
  }, [pins, routePoints, selectedPoint, radiusMeters]);

  return (
    <div
      ref={containerRef}
      className={`overflow-hidden rounded-2xl border-2 border-[#172a46] bg-[#f2f7fc] ${className}`}
    />
  );
}
