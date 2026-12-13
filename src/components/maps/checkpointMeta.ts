import type { CheckpointKind } from '../../data/trailMapsData';

export interface CheckpointKindMeta {
  kind: CheckpointKind;
  label: string;
  shortLabel: string;
  icon: string;
  color: string;
  svgSymbol: string;
}

export const CHECKPOINT_KIND_META: Record<CheckpointKind, CheckpointKindMeta> = {
  start: {
    kind: 'start',
    label: 'Starting Point',
    shortLabel: 'Start',
    icon: 'flag',
    color: '#1F5C3B',
    svgSymbol: '<path d="M-3 4V-4.5M-3-4.5L4-2L-3 0.5" stroke="#FAF7F0" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="#FAF7F0"/>',
  },
  destination: {
    kind: 'destination',
    label: 'Final Destination',
    shortLabel: 'Finish / Summit',
    icon: 'landscape',
    color: '#9C4221',
    svgSymbol: '<path d="M-5 3.5L-0.8-4L2.2 1L3.5-1L5 3.5Z" fill="#FAF7F0"/>',
  },
  campsite: {
    kind: 'campsite',
    label: 'Campsite',
    shortLabel: 'Camp',
    icon: 'camping',
    color: '#4E3624',
    svgSymbol: '<path d="M-4.8 3.5L0-4.2L4.8 3.5Z" fill="none" stroke="#FAF7F0" stroke-width="1.5" stroke-linejoin="round"/><path d="M-1.5 3.5L0 0.5L1.5 3.5" fill="none" stroke="#FAF7F0" stroke-width="1.2"/>',
  },
  village: {
    kind: 'village',
    label: 'Village / Settlement',
    shortLabel: 'Village',
    icon: 'cottage',
    color: '#8C6239',
    svgSymbol: '<path d="M-4.5-0.2L0-4.2L4.5-0.2M-3.2 0.2V3.8H3.2V0.2" fill="none" stroke="#FAF7F0" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>',
  },
  viewpoint: {
    kind: 'viewpoint',
    label: 'Viewpoint',
    shortLabel: 'Viewpoint',
    icon: 'visibility',
    color: '#2B6CB0',
    svgSymbol: '<path d="M-5 0C-3.4-2.8 3.4-2.8 5 0C3.4 2.8-3.4 2.8-5 0Z" fill="none" stroke="#FAF7F0" stroke-width="1.35"/><circle cx="0" cy="0" r="1.5" fill="#FAF7F0"/>',
  },
  water: {
    kind: 'water',
    label: 'Water Source / Crossing',
    shortLabel: 'Water',
    icon: 'water_drop',
    color: '#2A7B88',
    svgSymbol: '<path d="M0-4.4C2.4-1.2 3.6 0.6 3.6 2A3.6 3.6 0 0 1 -3.6 2C-3.6 0.6-2.4-1.2 0-4.4Z" fill="#FAF7F0"/>',
  },
  landmark: {
    kind: 'landmark',
    label: 'Landmark',
    shortLabel: 'Landmark',
    icon: 'explore',
    color: '#5B6E4F',
    svgSymbol: '<polygon points="0,-4.4 2.8,0 0,4.4 -2.8,0" fill="#FAF7F0"/>',
  },
  emergency: {
    kind: 'emergency',
    label: 'Emergency Access / Exit',
    shortLabel: 'Exit / Checkpost',
    icon: 'local_hospital',
    color: '#A62626',
    svgSymbol: '<path d="M0-3.8V3.8M-3.8 0H3.8" stroke="#FAF7F0" stroke-width="2" stroke-linecap="round"/>',
  },
};

export const ALL_CHECKPOINT_KINDS: CheckpointKind[] = [
  'start',
  'destination',
  'campsite',
  'village',
  'viewpoint',
  'water',
  'landmark',
  'emergency',
];
