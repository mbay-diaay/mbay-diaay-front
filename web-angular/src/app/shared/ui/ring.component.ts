import { Component, computed, input } from "@angular/core";

/** Une part de l'anneau : valeur et couleur (jeton CSS, ex. `var(--v2-citron)`). */
export type RingSegment = { value: number; color: string };

const RADIUS = 50;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
/** Petit espace entre deux parts, en unités du cercle. */
const GAP = 2.5;

/**
 * Anneau (diagramme circulaire évidé) en SVG : léger, net à toutes les tailles, couleurs de la charte.
 * Le centre reçoit le contenu projeté (chiffre clé, pourcentage…).
 *
 * `<ui-ring [segments]="[{ value: 70, color: 'var(--v2-citron)' }]" [size]="160">70 %</ui-ring>`
 */
@Component({
  selector: "ui-ring",
  host: { class: "relative inline-grid shrink-0 place-items-center" },
  styles: `
    circle.part {
      transition: stroke-dasharray 0.6s cubic-bezier(0.32, 0.72, 0, 1);
    }
    @media (prefers-reduced-motion: reduce) {
      circle.part {
        transition: none;
      }
    }
  `,
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" [attr.r]="radius" fill="none" [attr.stroke]="track()" [attr.stroke-width]="thickness()" />
      @for (arc of arcs(); track $index) {
        <circle
          class="part"
          cx="60"
          cy="60"
          [attr.r]="radius"
          fill="none"
          [attr.stroke]="arc.color"
          [attr.stroke-width]="thickness()"
          [attr.stroke-dasharray]="arc.length + ' ' + circumference"
          [attr.stroke-dashoffset]="-arc.offset"
          stroke-linecap="butt"
          transform="rotate(-90 60 60)"
        />
      }
    </svg>
    <div class="absolute inset-0 grid place-items-center text-center">
      <div><ng-content /></div>
    </div>
  `,
})
export class UiRingComponent {
  /** Parts de l'anneau, dans l'ordre d'affichage (sens horaire à partir du haut). */
  readonly segments = input<RingSegment[]>([]);
  /** Total représenté par le cercle entier ; par défaut, la somme des parts. */
  readonly total = input<number | null>(null);
  readonly size = input(150);
  readonly thickness = input(14);
  readonly track = input("var(--v2-separateur)");

  protected readonly radius = RADIUS;
  protected readonly circumference = CIRCUMFERENCE;

  protected readonly arcs = computed(() => {
    const parts = this.segments().filter((segment) => segment.value > 0);
    const sum = parts.reduce((acc, segment) => acc + segment.value, 0);
    const whole = Math.max(this.total() ?? sum, sum);
    if (!whole) return [];
    const gap = parts.length > 1 ? GAP : 0;
    let offset = 0;
    return parts.map((segment) => {
      const full = (segment.value / whole) * CIRCUMFERENCE;
      const arc = { color: segment.color, length: Math.max(full - gap, 0.5), offset };
      offset += full;
      return arc;
    });
  });
}
