// Shared canvas component rendering a player's custom Coat of Arms heraldic shield.
import { useEffect, useRef } from 'react';
import { drawCoatOfArms, type CoatOfArmsConfig } from '@/domain/heraldry';

export interface CoatOfArmsCanvasProps {
  config: CoatOfArmsConfig;
  size?: number;
  className?: string;
}

export function CoatOfArmsCanvas({ config, size = 120, className }: CoatOfArmsCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' && window.devicePixelRatio ? Math.min(window.devicePixelRatio, 2) : 1;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCoatOfArms(ctx, config, size);
  }, [config, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label={config.motto ? `Coat of Arms: ${config.motto}` : 'Coat of Arms'}
      style={{ width: `${size}px`, height: `${size}px` }}
    />
  );
}
