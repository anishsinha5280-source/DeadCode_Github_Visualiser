export type NarrativeStage = 'intro' | 'understand' | 'complexity' | 'workspace' | 'converge';

export interface ScrollChoreographyState {
  /** Normalized scroll progress across entire page [0..1] */
  scrollProgress: number;
  /** Current narrative stage */
  stage: NarrativeStage;
  /** Progressive dependency edge draw fraction [0..1] */
  edgeReveal: number;
  /** Radial fragmentation / scatter factor for Section C [0..1] */
  explosion: number;
  /** Cycle & complexity emphasis factor [0..1] */
  stressFocus: number;
  /** Global rotation speed multiplier */
  spinRate: number;
  /** Target camera position */
  camPos: [number, number, number];
  /** Target camera lookAt */
  camTarget: [number, number, number];
  /** Stage opacity / visibility multiplier for workspace transition */
  stageDim: number;
}

export const choreographyRef: { current: ScrollChoreographyState } = {
  current: {
    scrollProgress: 0,
    stage: 'intro',
    edgeReveal: 0.42,
    explosion: 0,
    stressFocus: 0.15,
    spinRate: 0.08,
    camPos: [0.6, 0.8, 13.5],
    camTarget: [-1.4, 0.1, 0],
    stageDim: 1,
  },
};
