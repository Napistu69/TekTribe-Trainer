import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const SKY_VERT = `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const SKY_FRAG = `
varying vec3 vWorld;
void main() {
  vec3 dir = normalize(vWorld - cameraPosition);
  float height = clamp((dir.y + 0.08) / 0.92, 0.0, 1.0);
  vec3 horizon = vec3(0.910, 0.675, 0.420);
  vec3 zenith = vec3(0.345, 0.620, 0.820);
  vec3 color = mix(horizon, zenith, pow(height, 0.72));
  vec3 sunDir = normalize(vec3(-0.42, 0.26, 0.38));
  float glow = pow(max(dot(dir, sunDir), 0.0), 18.0);
  color = mix(color, vec3(1.0, 0.886, 0.690), glow * 0.62);
  gl_FragColor = vec4(color, 1.0);
}
`;

export function PetraSkyDome() {
  const mesh = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  useLayoutEffect(() => () => material.dispose(), [material]);

  useFrame(() => {
    mesh.current?.position.copy(camera.position);
  });

  return (
    <mesh ref={mesh} frustumCulled={false} renderOrder={-20} material={material}>
      <sphereGeometry args={[180, 28, 18]} />
    </mesh>
  );
}

export function DistantMesaRing() {
  const geometry = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const count = 18;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + 0.11;
      const radius = 62 + (i % 4) * 8;
      const width = 18 + (i % 5) * 3.6;
      const height = 11 + (i % 6) * 2.4;
      const depth = 10 + (i % 3) * 2.8;
      const mesa = new THREE.BoxGeometry(width, height, depth);
      mesa.rotateY(angle + (i % 2 === 0 ? 0.18 : -0.12));
      mesa.translate(Math.sin(angle) * radius, height * 0.38 - 1.2, Math.cos(angle) * radius);
      parts.push(mesa);
      if (i % 2 === 0) {
        const cap = new THREE.BoxGeometry(width * 0.58, height * 0.42, depth * 0.68);
        cap.rotateY(angle);
        cap.translate(
          Math.sin(angle) * (radius + 1.6),
          height * 0.72,
          Math.cos(angle) * (radius + 1.6),
        );
        parts.push(cap);
      }
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((part) => part.dispose());
    return merged ?? new THREE.BoxGeometry(1, 1, 1);
  }, []);

  useLayoutEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <meshStandardMaterial color="#9A6844" roughness={0.96} metalness={0} fog />
    </mesh>
  );
}
