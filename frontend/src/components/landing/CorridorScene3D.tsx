"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface CorridorScene3DProps {
  activeRouteId: string;
  reducedMotion: boolean;
}

function ViaductParticles({
  activeRouteId,
  reducedMotion,
}: {
  activeRouteId: string;
  reducedMotion: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const pulseRef = useRef<THREE.Mesh>(null);
  const secondaryPulseRef = useRef<THREE.Mesh>(null);

  const curve = useMemo(() => {
    const shift = activeRouteId === "kasur" ? 0 : activeRouteId === "bahria" ? 0.06 : -0.05;
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.75, 0.72 + shift, 0.5),
      new THREE.Vector3(-0.78, 0.14 + shift * 0.6, 0.2),
      new THREE.Vector3(0.05, -0.18, -0.18),
      new THREE.Vector3(0.68, -0.30, -0.68),
    ]);
  }, [activeRouteId]);

  const stipplePositions = useMemo(() => {
    const count = 240;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const p = curve.getPoint(t);
      arr[i * 3] = p.x + Math.sin(i * 19.7) * 0.09;
      arr[i * 3 + 1] = p.y + Math.cos(i * 13.3) * 0.07 - 0.18;
      arr[i * 3 + 2] = p.z + Math.sin(i * 7.1) * 0.09;
    }
    return arr;
  }, [curve]);

  const tubeGeometry = useMemo(() => new THREE.TubeGeometry(curve, 48, 0.022, 8, false), [curve]);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    if (!reducedMotion) {
      const targetRotY = state.pointer.x * 0.06;
      const targetRotX = -state.pointer.y * 0.035;
      groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, targetRotY, Math.min(1, delta * 3));
      groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, targetRotX, Math.min(1, delta * 3));

      const speed = activeRouteId === "kasur" ? 0.19 : activeRouteId === "bahria" ? 0.24 : 0.28;
      const t1 = (state.clock.elapsedTime * speed) % 1;
      const t2 = (t1 + 0.48) % 1;
      if (pulseRef.current) pulseRef.current.position.copy(curve.getPointAt(t1));
      if (secondaryPulseRef.current) secondaryPulseRef.current.position.copy(curve.getPointAt(t2));
    }
  });

  return (
    <group ref={groupRef}>
      <mesh geometry={tubeGeometry}>
        <meshBasicMaterial color="#2563a8" transparent opacity={0.34} />
      </mesh>

      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[stipplePositions, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#172a46" size={0.03} transparent opacity={0.55} sizeAttenuation />
      </points>

      <mesh ref={pulseRef} position={[-0.78, 0.14, 0.2]}>
        <sphereGeometry args={[0.062, 16, 16]} />
        <meshBasicMaterial color="#172a46" />
      </mesh>

      <mesh ref={secondaryPulseRef} position={[0.05, -0.18, -0.18]}>
        <sphereGeometry args={[0.05, 16, 16]} />
        <meshBasicMaterial color="#f7e64a" />
      </mesh>
    </group>
  );
}

export function CorridorScene3D({ activeRouteId, reducedMotion }: CorridorScene3DProps) {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0.1, 0.45, 3.6], fov: 38 }}
        gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      >
        <ViaductParticles activeRouteId={activeRouteId} reducedMotion={reducedMotion} />
      </Canvas>
    </div>
  );
}
