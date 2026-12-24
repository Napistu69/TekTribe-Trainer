import type { PointerEvent } from 'react';

export type RadialSliceId =
  | 'attack'
  | 'dodo'
  | 'parasaur'
  | 'recall'
  | 'ankylo'
  | 'scan';

export interface RadialSlice {
  id: RadialSliceId;
  label: string;
}

export const RADIAL_SLICES: RadialSlice[] = [
  { id: 'attack', label: 'Attack Node' },
  { id: 'dodo', label: 'Switch: Dodo' },
  { id: 'parasaur', label: 'Switch: Parasaur' },
  { id: 'recall', label: 'Recall / Follow' },
  { id: 'ankylo', label: 'Switch: Ankylo' },
  { id: 'scan', label: 'Scan / Sonar' },
];

export const RADIAL_DEADZONE = 28;
export const RADIAL_CURSOR_MAX = 86;

const CX = 120;
const CY = 120;
const OUTER = 108;
const INNER = 44;

export function clampRadialCursor(x: number, y: number): { x: number; y: number } {
  const mag = Math.hypot(x, y);
  if (mag <= RADIAL_CURSOR_MAX || mag === 0) return { x, y };
  const scale = RADIAL_CURSOR_MAX / mag;
  return { x: x * scale, y: y * scale };
}

export function pickRadialSlice(dx: number, dy: number): RadialSliceId | null {
  if (Math.hypot(dx, dy) < RADIAL_DEADZONE) return null;
  let fromTop = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
  if (fromTop < 0) fromTop += 360;
  const index = Math.floor(((fromTop + 30) % 360) / 60);
  return RADIAL_SLICES[index]?.id ?? null;
}

function polar(radius: number, angleDeg: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: CX + radius * Math.cos(rad),
    y: CY + radius * Math.sin(rad),
  };
}

function slicePath(index: number): string {
  const start = index * 60 - 30;
  const end = start + 60;
  const outerStart = polar(OUTER, start);
  const outerEnd = polar(OUTER, end);
  const innerEnd = polar(INNER, end);
  const innerStart = polar(INNER, start);
  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${OUTER} ${OUTER} 0 0 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${INNER} ${INNER} 0 0 0 ${innerStart.x} ${innerStart.y}`,
    'Z',
  ].join(' ');
}

export interface WorldRadialWheelProps {
  open: boolean;
  cursor: { x: number; y: number };
  activeSlice: RadialSliceId | null;
  interactive: boolean;
  onHoverSlice: (slice: RadialSliceId | null) => void;
  onChooseSlice: (slice: RadialSliceId) => void;
  onCancel: () => void;
}

export function WorldRadialWheel({
  open,
  cursor,
  activeSlice,
  interactive,
  onHoverSlice,
  onChooseSlice,
  onCancel,
}: WorldRadialWheelProps) {
  if (!open) return null;

  const activeLabel = activeSlice
    ? RADIAL_SLICES.find((slice) => slice.id === activeSlice)?.label ?? 'Cancel'
    : 'Cancel';

  const pointFromEvent = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 240 - CX;
    const y = ((event.clientY - rect.top) / rect.height) * 240 - CY;
    return { x, y };
  };

  return (
    <div
      className={`world-radial-wheel${interactive ? ' is-interactive' : ''}`}
      role="dialog"
      aria-label="Companion radial wheel"
    >
      <svg
        className="world-radial-svg"
        viewBox="0 0 240 240"
        onPointerMove={(event) => {
          if (!interactive) return;
          const point = pointFromEvent(event);
          onHoverSlice(pickRadialSlice(point.x, point.y));
        }}
        onPointerUp={(event) => {
          if (!interactive) return;
          const point = pointFromEvent(event);
          const slice = pickRadialSlice(point.x, point.y);
          if (slice) onChooseSlice(slice);
          else onCancel();
        }}
      >
        <circle className="world-radial-back" cx={CX} cy={CY} r={OUTER + 6} />
        {RADIAL_SLICES.map((slice, index) => {
          const mid = polar(76, index * 60);
          const active = activeSlice === slice.id;
          return (
            <g key={slice.id}>
              <path
                className={`world-radial-slice${active ? ' is-active' : ''}`}
                d={slicePath(index)}
              />
              <text
                className={`world-radial-slice-label${active ? ' is-active' : ''}`}
                x={mid.x}
                y={mid.y}
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {slice.label.replace('Switch: ', '')}
              </text>
            </g>
          );
        })}
        <circle className="world-radial-hub" cx={CX} cy={CY} r={INNER - 4} />
        <text
          className="world-radial-hub-label"
          x={CX}
          y={CY}
          textAnchor="middle"
          dominantBaseline="middle"
        >
          {activeLabel}
        </text>
        <circle
          className="world-radial-cursor"
          cx={CX + cursor.x}
          cy={CY + cursor.y}
          r={5}
        />
      </svg>
    </div>
  );
}
