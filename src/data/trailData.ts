export type RouteName =
  | 'home'
  | 'destination'
  | 'checklist'
  | 'shared-checklist'
  | 'budget'
  | 'community'
  | 'dashboard'
  | 'profile'
  | 'auth';

export type DestinationId =
  | 'sandakphu'
  | 'singalila'
  | 'goechala'
  | 'dzongri'
  | 'hampta'
  | 'triund'
  | 'kedarkantha'
  | 'valley';

export type DifficultyLevel = 'Easy' | 'Moderate' | 'Challenging';
export type SeasonName = 'Spring' | 'Summer' | 'Autumn' | 'Winter';

export interface Destination {
  id: DestinationId;
  name: string;
  shortName: string;
  state: 'West Bengal' | 'Sikkim' | 'Himachal Pradesh' | 'Uttarakhand';
  season: SeasonName[];
  seasonLabel: string;
  difficulty: DifficultyLevel;
  durationDays: number;
  durationLabel: string;
  defaultPlannerDays: number;
  recommendedDaysLabel: string;
  altitude: string;
  hub: string;
  budgetValue: number;
  budgetLabel: string;
  detailBudgetLabel: string;
  permitPerPerson: number;
  baseTransport: number;
  image: string;
  alt: string;
  tags: string[];
  recommendedTemplate: ChecklistTemplateKey;
  subtitle: string;
  overview: string;
  permits: string;
  safety: string;
  itinerary: string[];
  gear: string[];
  quote: string;
  author: string;
}

export type ChecklistCategory =
  | 'All'
  | 'Clothing'
  | 'Footwear'
  | 'Backpacking Gear'
  | 'Camping Equipment'
  | 'Food & Hydration'
  | 'Personal Essentials'
  | 'First Aid & Safety'
  | 'Electronics';

export type ChecklistTemplateKey = 'standard' | 'winter' | 'weekend';

export interface ChecklistItem {
  id: number;
  name: string;
  category: Exclude<ChecklistCategory, 'All'>;
  packed: boolean;
  quantity?: number;
  notes?: string;
  custom?: boolean;
}

export interface PostComment {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar?: string;
  text: string;
  createdAt: string;
}

export interface CommunityStory {
  id: string;
  handle: string;
  authorId?: string;
  authorName?: string;
  authorAvatar?: string;
  title?: string;
  destId: DestinationId;
  dest: string;
  state: Destination['state'] | 'Other';
  date: string;
  spend: string;
  rating: string;
  image: string;
  quote: string;
  likes?: string[];
  comments?: PostComment[];
  likesCount?: number;
  commentsCount?: number;
  likedByMe?: boolean;
  isCloud?: boolean;
  createdAt?: string;
}

export interface GalleryPhoto {
  id: string;
  image: string;
  alt: string;
  handle: string;
  locationLabel: string;
  communityDateLabel: string;
  caption: string;
  communityCaption: string;
  featuredInCommunity: boolean;
}

export interface GearRentalOption {
  id: string;
  label: string;
  cost: number;
  defaultChecked: boolean;
}

export const HERO_IMAGE = '/assets/trails/hero_himalaya_trek.jpg';
export const HERO_SUNRISE_VIDEO = '/assets/videos/hero_himalaya_sunrise.mp4';
export const HERO_SUNRISE_POSTER = '/assets/trails/hero_himalaya_sunrise.jpg';
export const HERO_SUNSET_VIDEO = '/assets/videos/hero_himalaya_sunrise.mp4';
export const HERO_SUNSET_POSTER = '/assets/trails/hero_himalaya_sunrise.jpg';

export const CTA_MOUNTAINS_IMAGE = '/assets/trails/cta_himalaya_sunset.jpg';

export const IMAGES = {
  sandakphu: '/assets/trails/sandakphu.jpg',
  singalila: '/assets/trails/singalila.jpg',
  goechala: '/assets/trails/goechala.jpg',
  dzongri: '/assets/trails/dzongri.jpg',
  hampta: '/assets/trails/hampta.jpg',
  triund: '/assets/trails/triund.jpg',
  kedarkantha: '/assets/trails/kedarkantha.jpg',
  valley: '/assets/trails/valley_of_flowers.jpg',
  campsite: '/assets/trails/alpine_lake_camp.jpg',
  village: '/assets/trails/sankri_village.jpg',
} as const;

export const DESTINATIONS: Destination[] = [
  {
    id: 'sandakphu',
    name: 'Sandakphu',
    shortName: 'Sandakphu',
    state: 'West Bengal',
    season: ['Spring', 'Autumn'],
    seasonLabel: 'Mar–May, Oct–Dec',
    difficulty: 'Moderate',
    durationDays: 6,
    durationLabel: '6 Days',
    defaultPlannerDays: 6,
    recommendedDaysLabel: '6 days',
    altitude: '3,636 m (11,929 ft)',
    hub: 'Manebhanjan / NJP',
    budgetValue: 9500,
    budgetLabel: 'From ~₹9,500*',
    detailBudgetLabel: '~₹9,500*',
    permitPerPerson: 350,
    baseTransport: 1800,
    image: IMAGES.sandakphu,
    alt: 'Sandakphu ridge at sunrise overlooking Kanchenjunga peaks',
    tags: ['teahouse', 'ridge', 'kanchenjunga', 'beginner-friendly'],
    recommendedTemplate: 'standard',
    subtitle:
      "A classic Himalayan ridge trek offering panoramic views of four of the world's five highest peaks, with cozy village teahouses along the way.",
    overview:
      'Sandakphu follows a well-defined ridge trail through Singalila National Park. Because warm homestays and teahouses exist at every stage, first-time trekkers do not have to carry heavy tents or cooking gear.',
    permits:
      'Singalila National Park entry ticket and valid photo ID required at the Manebhanjan checkpost.',
    safety:
      'Ridge winds drop temperatures sharply after sunset; carry a windproof shell and thermal layer.',
    itinerary: [
      'Day 1: Arrive at Manebhanjan and hike to Tumling (2,970 m)',
      'Day 2: Tumling to Kalipokhri through bamboo and rhododendron forests',
      'Day 3: Kalipokhri to Sandakphu summit ridge (3,636 m)',
      'Day 4: Sunrise over Kanchenjunga & Everest, descend to Srikhola',
      'Day 5–6: Return to Sepi / NJP railhead',
    ],
    gear: [
      'Broken-in trekking shoes',
      'Windproof outer shell',
      'Warm fleece & thermals',
      'Headlamp for sunrise walks',
    ],
    quote:
      '“Staying in village homestays meant I didn’t need heavy camping gear. Starting early gave us crystal-clear Kanchenjunga views.”',
    author: '— @meera_walks (Sample)',
  },
  {
    id: 'singalila',
    name: 'Singalila National Park',
    shortName: 'Singalila',
    state: 'West Bengal',
    season: ['Spring', 'Autumn'],
    seasonLabel: 'Mar–May, Oct–Nov',
    difficulty: 'Easy',
    durationDays: 4,
    durationLabel: '3–4 Days',
    defaultPlannerDays: 4,
    recommendedDaysLabel: '4 days',
    altitude: '2,970 m (9,744 ft)',
    hub: 'Manebhanjan / NJP',
    budgetValue: 7200,
    budgetLabel: 'From ~₹7,200*',
    detailBudgetLabel: '~₹7,200*',
    permitPerPerson: 300,
    baseTransport: 1600,
    image: IMAGES.singalila,
    alt: 'Misty rhododendron forest trail in Singalila National Park',
    tags: ['forest', 'wildlife', 'camping', 'beginner'],
    recommendedTemplate: 'weekend',
    subtitle:
      'Moss-draped oak forests, blooming spring rhododendrons, and serene village trails spanning the lower Singalila sanctuary.',
    overview:
      'An approachable shorter alternative to the full Sandakphu route, ideal for nature lovers and first-time hikers wanting gentle forest climbs with comfortable village stays.',
    permits:
      'Singalila National Park entry ticket and mandatory certified local guide registration at Manebhanjan.',
    safety:
      'Forest trails grow misty quickly in the afternoon—stick with your guide and carry a lightweight rain poncho.',
    itinerary: [
      'Day 1: Drive from NJP to Manebhanjan and walk to Chitrey',
      'Day 2: Forest walk from Chitrey to Tonglu & Tumling',
      'Day 3: Morning ridge walk toward Joubari and Gairibas',
      'Day 4: Descend gently to Manebhanjan and transfer to NJP',
    ],
    gear: [
      'Grip trekking shoes',
      'Rain poncho & pack cover',
      'Light fleece jacket',
      'Binoculars for birdlife',
    ],
    quote:
      '“Morning mist drifting through Singalila’s moss-covered oaks made every slow kilometre unforgettable.”',
    author: '— @tania_b (Sample)',
  },
  {
    id: 'goechala',
    name: 'Goechala',
    shortName: 'Goechala',
    state: 'Sikkim',
    season: ['Spring', 'Autumn'],
    seasonLabel: 'Apr–May, Oct–Nov',
    difficulty: 'Challenging',
    durationDays: 10,
    durationLabel: '9–10 Days',
    defaultPlannerDays: 10,
    recommendedDaysLabel: '10 days',
    altitude: '4,940 m (16,207 ft)',
    hub: 'Yuksom / NJP',
    budgetValue: 18500,
    budgetLabel: 'From ~₹18,500*',
    detailBudgetLabel: '~₹18,500*',
    permitPerPerson: 1200,
    baseTransport: 2600,
    image: IMAGES.goechala,
    alt: 'Goechala mountain pass with prayer flags and snow peaks',
    tags: ['high-altitude', 'pass', 'expedition'],
    recommendedTemplate: 'winter',
    subtitle:
      'A high-altitude expedition deep inside Kanchenjunga National Park for trekkers ready for multi-day endurance.',
    overview:
      'Best attempted after completing at least one 3,500 m+ trek, Goechala rewards patience with towering close-up views of Kanchenjunga.',
    permits:
      'Mandatory Kanchenjunga National Park & Sikkim trekking permits via a registered local operator.',
    safety:
      'Strict acclimatization rest days at Dzongri are critical to prevent altitude sickness.',
    itinerary: [
      'Day 1–2: Yuksom to Sachen and Tshoka',
      'Day 3–4: Tshoka to Dzongri + acclimatization day',
      'Day 5–7: Thansing, Lamuney, and Goechala Viewpoint 1',
      'Day 8–10: Return descent to Yuksom',
    ],
    gear: [
      '50–60L backpack',
      'Sub-zero sleeping bag',
      'Trekking poles',
      'High-altitude first-aid',
    ],
    quote:
      '“Taking the acclimatization day at Dzongri seriously made the summit morning feel manageable.”',
    author: '— @neha_peaks (Sample)',
  },
  {
    id: 'dzongri',
    name: 'Dzongri',
    shortName: 'Dzongri',
    state: 'Sikkim',
    season: ['Spring', 'Autumn'],
    seasonLabel: 'Mar–May, Oct–Nov',
    difficulty: 'Moderate',
    durationDays: 6,
    durationLabel: '5–6 Days',
    defaultPlannerDays: 6,
    recommendedDaysLabel: '6 days',
    altitude: '4,200 m (13,779 ft)',
    hub: 'Yuksom / NJP',
    budgetValue: 12500,
    budgetLabel: 'From ~₹12,500*',
    detailBudgetLabel: '~₹12,500*',
    permitPerPerson: 900,
    baseTransport: 2400,
    image: IMAGES.dzongri,
    alt: 'Dzongri alpine meadow in Sikkim',
    tags: ['meadow', 'trekking', 'sikkim'],
    recommendedTemplate: 'standard',
    subtitle:
      'An alpine meadow climb from historic Yuksom crowned by a sweeping sunrise panorama of the entire Kanchenjunga massif.',
    overview:
      'Dzongri follows the scenic lower half of the Goechala route, letting intermediate beginners experience true high-altitude Sikkim meadows without pushing nearly to 5,000 metres.',
    permits:
      'Kanchenjunga National Park permit and medical fitness certificate arranged through a local Sikkim agency.',
    safety:
      'The climb from Tshoka to Dzongri is steady and steep—hydrate well and ascend at a conversational pace.',
    itinerary: [
      'Day 1: Yuksom to Sachen riverside camp',
      'Day 2: Sachen to Tshoka via Bakhim village',
      'Day 3: Tshoka to Dzongri through Phedang rhododendrons',
      'Day 4: Pre-dawn hike to Dzongri Top (4,200 m) and return to camp',
      'Day 5–6: Descend back to Tshoka and Yuksom',
    ],
    gear: [
      '40–50L backpack with rain cover',
      'Trekking poles for steep descent',
      'Warm insulated jacket',
      'Headlamp & spare batteries',
    ],
    quote:
      '“Reaching Dzongri Top before sunrise gave us pink light across Pandim and Kanchenjunga without needing a 10-day leave.”',
    author: '— @kiran_frames (Sample)',
  },
  {
    id: 'hampta',
    name: 'Hampta Pass',
    shortName: 'Hampta Pass',
    state: 'Himachal Pradesh',
    season: ['Summer', 'Autumn'],
    seasonLabel: 'Jun–Sep',
    difficulty: 'Moderate',
    durationDays: 5,
    durationLabel: '5 Days',
    defaultPlannerDays: 5,
    recommendedDaysLabel: '5 days',
    altitude: '4,270 m (14,010 ft)',
    hub: 'Manali / Kullu',
    budgetValue: 8800,
    budgetLabel: 'From ~₹8,800*',
    detailBudgetLabel: '~₹8,800*',
    permitPerPerson: 400,
    baseTransport: 1900,
    image: IMAGES.hampta,
    alt: 'Lush green valley and glacial stream at Hampta Pass',
    tags: ['crossover', 'valley', 'camping'],
    recommendedTemplate: 'standard',
    subtitle:
      'A dramatic crossover trek linking lush green Kullu meadows to the stark, windswept moonscapes of Lahaul and Spiti.',
    overview:
      'Few beginner-accessible trails offer such striking scenery changes in just five days—maple woods, glacial river crossings, snow bridges, and an optional detour to Chandratal Lake.',
    permits:
      'Himachal Forest Department camping permit and local environmental fee collected near Manali/Jobra.',
    safety:
      'Cross icy glacial streams early in the morning when snowmelt flow is lowest, wearing secure sandals.',
    itinerary: [
      'Day 1: Drive Manali to Jobra and trek to Chika camp',
      'Day 2: Chika to Balu Ka Gera along the Rani Nallah',
      'Day 3: Cross Hampta Pass (4,270 m) and descend to Shea Goru',
      'Day 4: Descend to Chatru; evening visit to Chandratal (road permitting)',
      'Day 5: Drive back to Manali via Atal Tunnel',
    ],
    gear: [
      'Quick-dry trekking trousers',
      'Waterproof shell & pack cover',
      'Floaters for stream crossings',
      'Warm sleeping layers',
    ],
    quote:
      '“Walking from emerald green pastures into barren Lahaul peaks in a single afternoon felt like stepping onto another planet.”',
    author: '— @sara_on_trail (Sample)',
  },
  {
    id: 'triund',
    name: 'Triund',
    shortName: 'Triund',
    state: 'Himachal Pradesh',
    season: ['Spring', 'Summer', 'Autumn'],
    seasonLabel: 'Mar–Jun, Sep–Nov',
    difficulty: 'Easy',
    durationDays: 2,
    durationLabel: '2 Days',
    defaultPlannerDays: 3,
    recommendedDaysLabel: '2–3 days',
    altitude: '2,850 m (9,350 ft)',
    hub: 'McLeod Ganj / Dharamshala',
    budgetValue: 4500,
    budgetLabel: 'From ~₹4,500*',
    detailBudgetLabel: '~₹4,500*',
    permitPerPerson: 200,
    baseTransport: 1600,
    image: IMAGES.triund,
    alt: 'Triund ridge campsite overlooking Dhauladhar range at sunset',
    tags: ['weekend', 'camping', 'beginner', 'solo'],
    recommendedTemplate: 'weekend',
    subtitle:
      "One of India's most accessible beginner ridge treks, rising above McLeod Ganj to face the dramatic Dhauladhar wall.",
    overview:
      'With a clear stone-paved trail and tea stalls along the ascent, Triund is an ideal first overnight trek for students and solo travellers.',
    permits:
      'Forest checkpost registration at Galu Devi temple; check local camping rules before pitching tents.',
    safety: 'Even in summer, ridge nights get chilly—pack a warm fleece and headlamp.',
    itinerary: [
      'Day 1: Morning ascent from Galu Devi to Triund ridge (4–5 hrs)',
      'Day 2: Sunrise over Dhauladhar peaks and descent to McLeod Ganj',
    ],
    gear: ['Daypack (30L)', 'Grip trekking shoes', 'Fleece & rain shell', '2L water bottle'],
    quote:
      '“I underestimated how cold it gets at night on the ridge. Carrying an extra thermal layer would have helped.”',
    author: '— @aarav_trails (Sample)',
  },
  {
    id: 'kedarkantha',
    name: 'Kedarkantha',
    shortName: 'Kedarkantha',
    state: 'Uttarakhand',
    season: ['Winter', 'Spring'],
    seasonLabel: 'Dec–Apr',
    difficulty: 'Easy',
    durationDays: 5,
    durationLabel: '5 Days',
    defaultPlannerDays: 5,
    recommendedDaysLabel: '5 days',
    altitude: '3,810 m (12,500 ft)',
    hub: 'Sankri / Dehradun',
    budgetValue: 7800,
    budgetLabel: 'From ~₹7,800*',
    detailBudgetLabel: '~₹7,800*',
    permitPerPerson: 450,
    baseTransport: 1700,
    image: IMAGES.kedarkantha,
    alt: 'Snow-covered pine forest trail at Kedarkantha',
    tags: ['snow', 'winter', 'summit', 'beginner'],
    recommendedTemplate: 'winter',
    subtitle:
      'A beloved beginner winter snow trek winding through pine forests and frozen clearings to a 360-degree summit.',
    overview:
      'Gradual daily elevation gain and well-supported base camps at Sankri make Kedarkantha a great introduction to winter trekking.',
    permits: 'Govind Wildlife Sanctuary forest permit obtained at Sankri.',
    safety: 'Microspikes and waterproof gloves are essential during winter snow months.',
    itinerary: [
      'Day 1: Drive from Dehradun to Sankri base village',
      'Day 2: Sankri to Juda Ka Talab frozen lake camp',
      'Day 3: Trek to Kedarkantha Base Camp',
      'Day 4: Pre-dawn summit push and descend to Hargaon',
      'Day 5: Return to Sankri and Dehradun',
    ],
    gear: [
      'Waterproof snow boots',
      'Down jacket & thermals',
      'Microspikes & gaiters',
      'UV sunglasses',
    ],
    quote:
      '“Renting microspikes in Sankri saved me money as a student, and breaking in my shoes early prevented blisters.”',
    author: '— @rohan_solo (Sample)',
  },
  {
    id: 'valley',
    name: 'Valley of Flowers',
    shortName: 'Valley of Flowers',
    state: 'Uttarakhand',
    season: ['Summer'],
    seasonLabel: 'Jul–Sep',
    difficulty: 'Easy',
    durationDays: 6,
    durationLabel: '5–6 Days',
    defaultPlannerDays: 6,
    recommendedDaysLabel: '6 days',
    altitude: '3,658 m (12,000 ft)',
    hub: 'Govindghat / Rishikesh',
    budgetValue: 10500,
    budgetLabel: 'From ~₹10,500*',
    detailBudgetLabel: '~₹10,500*',
    permitPerPerson: 600,
    baseTransport: 2100,
    image: IMAGES.valley,
    alt: 'Wildflowers blooming in Valley of Flowers National Park',
    tags: ['flowers', 'valley', 'nature', 'beginner'],
    recommendedTemplate: 'standard',
    subtitle:
      'A UNESCO World Heritage alpine valley that erupts into hundreds of wildflower species during the sheltered monsoon months.',
    overview:
      'With stone guesthouses at Ghangaria serving as a steady base for day hikes into the valley, beginners can explore light with just a daypack and rain gear.',
    permits:
      'Mandatory Valley of Flowers National Park daily entry ticket issued at the Ghangaria forest gate.',
    safety:
      'Buffer an extra day for monsoon highway delays along the Joshimath–Rishikesh route and waterproof all electronics.',
    itinerary: [
      'Day 1: Drive Rishikesh to Govindghat / Joshimath',
      'Day 2: Shuttle to Pulna and hike to Ghangaria base village',
      'Day 3: Full-day hike inside Valley of Flowers, return to Ghangaria',
      'Day 4: Optional ascent to Hemkund Sahib glacial lake (4,329 m)',
      'Day 5–6: Descend to Pulna and drive back to Rishikesh',
    ],
    gear: [
      'Breathable rain jacket & pants',
      'Waterproof shoes with ankle grip',
      'Daypack with dry pouches',
      'Extra quick-dry socks',
    ],
    quote:
      '“Wildflowers carpeted the entire valley floor in late July—packing good rain gear let us enjoy every quiet drizzle.”',
    author: '— @arjun_lens (Sample)',
  },
];

export const DESTINATIONS_BY_ID: Record<DestinationId, Destination> = DESTINATIONS.reduce(
  (acc, dest) => {
    acc[dest.id] = dest;
    return acc;
  },
  {} as Record<DestinationId, Destination>,
);

export const CHECKLIST_CATEGORIES: ChecklistCategory[] = [
  'All',
  'Clothing',
  'Footwear',
  'Backpacking Gear',
  'Camping Equipment',
  'Food & Hydration',
  'Personal Essentials',
  'First Aid & Safety',
  'Electronics',
];

export const CHECKLIST_TEMPLATES: Record<ChecklistTemplateKey, ChecklistItem[]> = {
  standard: [
    { id: 1, name: 'Trekking shoes', category: 'Footwear', packed: true },
    { id: 2, name: 'Waterproof jacket', category: 'Clothing', packed: true },
    { id: 3, name: 'Thermal wear', category: 'Clothing', packed: false },
    { id: 4, name: 'Backpack (40–50L)', category: 'Backpacking Gear', packed: true },
    { id: 5, name: 'Rain cover', category: 'Backpacking Gear', packed: false },
    { id: 6, name: 'Sleeping bag', category: 'Camping Equipment', packed: true },
    { id: 7, name: 'Headlamp', category: 'Electronics', packed: false },
    { id: 8, name: 'Water bottle (2L)', category: 'Food & Hydration', packed: true },
    { id: 9, name: 'First-aid kit', category: 'First Aid & Safety', packed: true },
    { id: 10, name: 'Power bank', category: 'Electronics', packed: false },
    { id: 11, name: 'Woolen socks (3 pairs)', category: 'Footwear', packed: true },
    { id: 12, name: 'Fleece mid-layer', category: 'Clothing', packed: true },
    { id: 13, name: 'Trekking poles', category: 'Backpacking Gear', packed: false },
    { id: 14, name: 'Sleeping mat', category: 'Camping Equipment', packed: false },
    { id: 15, name: 'Electrolyte sachets', category: 'Food & Hydration', packed: true },
    { id: 16, name: 'Trail mix & energy bars', category: 'Food & Hydration', packed: true },
    { id: 17, name: 'Sunscreen & lip balm', category: 'Personal Essentials', packed: true },
    { id: 18, name: 'Quick-dry towel', category: 'Personal Essentials', packed: false },
    { id: 19, name: 'Whistle & blister tape', category: 'First Aid & Safety', packed: false },
    { id: 20, name: 'ID proof & permits copy', category: 'Personal Essentials', packed: true },
  ],
  winter: [
    { id: 101, name: 'Waterproof snow trekking boots', category: 'Footwear', packed: true },
    { id: 102, name: 'Down padded jacket (-10°C)', category: 'Clothing', packed: false },
    { id: 103, name: 'Base thermal top & bottom (2 sets)', category: 'Clothing', packed: true },
    { id: 104, name: 'Insulated waterproof gloves', category: 'Clothing', packed: false },
    { id: 105, name: 'Woolen beanie & neck gaiter', category: 'Clothing', packed: true },
    { id: 106, name: 'Microspikes & gaiters', category: 'Footwear', packed: false },
    { id: 107, name: 'Backpack (50L) + rain cover', category: 'Backpacking Gear', packed: true },
    { id: 108, name: 'Sub-zero sleeping bag', category: 'Camping Equipment', packed: true },
    { id: 109, name: 'Headlamp + spare batteries', category: 'Electronics', packed: false },
    { id: 110, name: 'Insulated water flask', category: 'Food & Hydration', packed: true },
    { id: 111, name: 'First-aid kit & altitude meds', category: 'First Aid & Safety', packed: true },
    { id: 112, name: 'UV sunglasses', category: 'Personal Essentials', packed: false },
  ],
  weekend: [
    { id: 201, name: 'Grip trekking shoes', category: 'Footwear', packed: true },
    { id: 202, name: 'Daypack (30L)', category: 'Backpacking Gear', packed: true },
    { id: 203, name: 'Light windproof jacket', category: 'Clothing', packed: true },
    { id: 204, name: 'Warm fleece for night camp', category: 'Clothing', packed: false },
    { id: 205, name: '2L water + trail snacks', category: 'Food & Hydration', packed: true },
    { id: 206, name: 'Headlamp or compact torch', category: 'Electronics', packed: false },
    { id: 207, name: 'Power bank & cable', category: 'Electronics', packed: true },
    { id: 208, name: 'Compact first-aid & band-aids', category: 'First Aid & Safety', packed: false },
  ],
};

export const INITIAL_STORIES: CommunityStory[] = [
  {
    id: 'story-aarav',
    handle: '@aarav_trails (Sample)',
    destId: 'triund',
    dest: 'Triund',
    state: 'Himachal Pradesh',
    date: 'Oct 2025',
    spend: '5,800',
    rating: '4.8',
    image: IMAGES.triund,
    quote:
      '“I completed my first Himalayan trek last October. The experience was incredible, but I underestimated how cold it would get at night. Carrying an additional thermal layer would have helped.”',
  },
  {
    id: 'story-meera',
    handle: '@meera_walks (Sample)',
    destId: 'sandakphu',
    dest: 'Sandakphu',
    state: 'West Bengal',
    date: 'Nov 2025',
    spend: '8,500',
    rating: '4.9',
    image: IMAGES.sandakphu,
    quote:
      '“Staying in village homestays along the Singalila ridge meant I didn’t need heavy camping gear. Starting early each morning gave us crystal-clear Kanchenjunga views.”',
  },
  {
    id: 'story-rohan',
    handle: '@rohan_solo (Sample)',
    destId: 'kedarkantha',
    dest: 'Kedarkantha',
    state: 'Uttarakhand',
    date: 'Jan 2026',
    spend: '7,900',
    rating: '4.7',
    image: IMAGES.kedarkantha,
    quote:
      '“Renting microspikes and gaiters in Sankri saved me a lot of money as a student. Breaking in my trekking shoes two weeks before the trip prevented any blisters.”',
  },
  {
    id: 'story-neha',
    handle: '@neha_peaks (Sample)',
    destId: 'goechala',
    dest: 'Goechala',
    state: 'Sikkim',
    date: 'Apr 2025',
    spend: '18,200',
    rating: '4.9',
    image: IMAGES.goechala,
    quote:
      '“Taking the acclimatization day at Dzongri seriously made the early-morning viewpoint climb feel steady and safe.”',
  },
];

export const GALLERY_PHOTOS: GalleryPhoto[] = [
  {
    id: 'gal-1',
    image: IMAGES.campsite,
    alt: 'Mirror reflection of snow-capped peaks in Chandratal alpine lake, Himachal Pradesh',
    handle: 'Photo: Lodhra',
    locationLabel: 'Himachal Pradesh • Chandratal Lake',
    communityDateLabel: 'Chandratal • CC BY-SA 3.0',
    caption: 'Still turquoise water reflecting high Himalayan peaks at Chandratal.',
    communityCaption: 'Mirror reflections at Chandratal alpine lake.',
    featuredInCommunity: true,
  },
  {
    id: 'gal-2',
    image: IMAGES.singalila,
    alt: 'Misty pine valley seen from the Singalila Ridge Trail in West Bengal',
    handle: 'Photo: Matt Stabile',
    locationLabel: 'West Bengal • Singalila Trail',
    communityDateLabel: 'Singalila • CC BY 2.0',
    caption: 'Morning mist drifting across the pine valleys along Singalila Ridge.',
    communityCaption: 'Morning mist over the Singalila Ridge pine valleys.',
    featuredInCommunity: true,
  },
  {
    id: 'gal-3',
    image: IMAGES.village,
    alt: 'Chitkul timber and stone mountain village beneath Himalayan peaks',
    handle: 'Photo: Vachadave',
    locationLabel: 'Himachal Pradesh • Chitkul Village',
    communityDateLabel: 'Chitkul • Public Domain',
    caption: 'Quiet mountain trail leading into timber-and-stone Chitkul village.',
    communityCaption: 'Timber-and-stone mountain village framed by snow peaks.',
    featuredInCommunity: true,
  },
  {
    id: 'gal-4',
    image: IMAGES.goechala,
    alt: 'Tibetan prayer flags overlooking Kanchenjunga at Goecha La pass, Sikkim',
    handle: 'Photo: Carsten.nebel',
    locationLabel: 'Sikkim • Goecha La',
    communityDateLabel: 'Goecha La • CC BY 3.0',
    caption: 'Prayer flags fluttering in crisp mountain air facing Kanchenjunga.',
    communityCaption: 'Prayer flags at Goecha La facing Kanchenjunga.',
    featuredInCommunity: false,
  },
  {
    id: 'gal-5',
    image: IMAGES.valley,
    alt: 'Pink wildflowers blooming in Valley of Flowers National Park, Uttarakhand',
    handle: 'Photo: Rohit Sharma',
    locationLabel: 'Uttarakhand • Valley of Flowers',
    communityDateLabel: 'Uttarakhand • CC BY-SA 4.0',
    caption: 'Wildflowers carpeting the alpine meadow beneath mist-covered peaks.',
    communityCaption: 'Wildflowers carpeting Valley of Flowers in bloom.',
    featuredInCommunity: false,
  },
  {
    id: 'gal-6',
    image: IMAGES.triund,
    alt: 'Trekker tents illuminated at dusk on Triund ridge above Kangra Valley',
    handle: 'Photo: Alok Kumar',
    locationLabel: 'Himachal Pradesh • Triund Camp',
    communityDateLabel: 'Triund • CC BY-SA 4.0',
    caption: 'Lantern-lit tents under twilight skies on the Triund ridge campsite.',
    communityCaption: 'Twilight tents along the Triund ridge campsite.',
    featuredInCommunity: false,
  },
];

export const TRAVEL_MONTHS = [
  {
    label: 'Jan',
    note: 'Best for winter snow trails: Kedarkantha (Uttarakhand). Carry sub-zero thermals.',
  },
  {
    label: 'Feb',
    note: 'Peak snow season on Kedarkantha; crisp winter views from Triund lower camp.',
  },
  {
    label: 'Mar',
    note: 'Spring begins: Sandakphu, Singalila, and Dzongri start blooming with rhododendrons.',
  },
  {
    label: 'Apr',
    note: 'Prime spring window: Sandakphu, Dzongri, Goechala, and Triund offer clear skies.',
  },
  {
    label: 'May',
    note: 'Warm days, pleasant ridges: Triund, Sandakphu, Dzongri, and early Hampta Pass.',
  },
  {
    label: 'Jun',
    note: 'Early summer escapes: Hampta Pass and Triund before heavy monsoon rains arrive.',
  },
  {
    label: 'Jul',
    note: 'Monsoon alert: Landslide risk in steep valleys. Valley of Flowers opens in full bloom.',
  },
  {
    label: 'Aug',
    note: 'Peak Valley of Flowers season; avoid high-risk monsoon slopes elsewhere.',
  },
  {
    label: 'Sep',
    note: 'Post-monsoon clarity returns: Hampta Pass, Triund, and Valley of Flowers shine.',
  },
  {
    label: 'Oct',
    note: 'Golden autumn visibility: Sandakphu, Goechala, Dzongri, and Triund are at their best.',
  },
  {
    label: 'Nov',
    note: 'Crisp mountain air: Sandakphu and Triund offer sharp Himalayan panoramas.',
  },
  {
    label: 'Dec',
    note: 'Early winter snow arrives on Kedarkantha and Sandakphu ridges.',
  },
] as const;

export const GEAR_RENTAL_OPTIONS: GearRentalOption[] = [
  { id: 'sleeping-bag', label: 'Sleeping bag (~₹450)', cost: 450, defaultChecked: true },
  { id: 'trekking-poles', label: 'Trekking poles (~₹250)', cost: 250, defaultChecked: false },
  { id: 'down-jacket', label: 'Down jacket (~₹500)', cost: 500, defaultChecked: false },
  { id: 'microspikes', label: 'Microspikes & gaiters (~₹350)', cost: 350, defaultChecked: false },
];

export const INDIAN_STATES: Array<'All' | Destination['state']> = [
  'All',
  'West Bengal',
  'Sikkim',
  'Himachal Pradesh',
  'Uttarakhand',
];

export function formatINR(amount: number): string {
  return '₹' + Math.round(amount).toLocaleString('en-IN');
}
