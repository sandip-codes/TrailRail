import type { DestinationId } from './trailData';

export interface SeasonalClimateBand {
  season: string;
  months: string;
  dayTempC: string;
  nightTempC: string;
  rainfallPattern: string;
  suitability: 'Prime' | 'Good' | 'Caution' | 'Closed / Avoid';
  summary: string;
}

export interface DestinationClimateProfile {
  destinationId: DestinationId;
  recommendedMonths: string;
  avoidMonths: string;
  typicalTempSummary: string;
  rainfallPattern: string;
  highlights: string[];
  weatherDifficulties: string[];
  seasons: SeasonalClimateBand[];
  climateNote: string;
}

export const DESTINATION_CLIMATE_PROFILES: Record<DestinationId, DestinationClimateProfile> = {
  sandakphu: {
    destinationId: 'sandakphu',
    recommendedMonths: 'March – May (Spring) & October – December (Autumn / Early Winter)',
    avoidMonths: 'Mid-June – Mid-September (Monsoon Closure & Heavy Mist)',
    typicalTempSummary: 'Daytime 8°C to 16°C · Nighttime -2°C to 6°C (colder on ridge Dec–Feb)',
    rainfallPattern:
      'Dry and crisp in Oct–Nov; occasional afternoon mist or showers in Apr–May; heavy monsoon rain Jun–Sep when Singalila National Park closes.',
    highlights: [
      'October–November offers the clearest panoramic views of Kanchenjunga and the Everest massif.',
      'March–April brings blooming rhododendron and magnolia forests along Gairibas and Kalipokhri.',
      'December adds crisp skies with light early frost on the ridge.',
    ],
    weatherDifficulties: [
      'Dense afternoon fog along the exposed border ridge can drop visibility to a few metres.',
      'Strong western crosswinds increase windchill sharply after 4 PM.',
      'Sub-zero overnight drops at Sandakphu (3,636 m) from mid-November through February.',
    ],
    seasons: [
      {
        season: 'Spring',
        months: 'Mar – May',
        dayTempC: '10°C – 17°C',
        nightTempC: '2°C – 7°C',
        rainfallPattern: 'Light afternoon showers possible in May',
        suitability: 'Prime',
        summary: 'Vibrant rhododendron blooms and pleasant daytime temperatures.',
      },
      {
        season: 'Monsoon',
        months: 'Jun – Sep',
        dayTempC: '11°C – 15°C',
        nightTempC: '6°C – 10°C',
        rainfallPattern: 'Heavy sustained rainfall & thick cloud cover',
        suitability: 'Closed / Avoid',
        summary: 'Singalila National Park typically closes mid-June to mid-September.',
      },
      {
        season: 'Autumn',
        months: 'Oct – Nov',
        dayTempC: '8°C – 15°C',
        nightTempC: '-1°C – 5°C',
        rainfallPattern: 'Minimal rainfall; dry, high-visibility mornings',
        suitability: 'Prime',
        summary: 'Sharpest mountain views and settled trekking weather.',
      },
      {
        season: 'Winter',
        months: 'Dec – Feb',
        dayTempC: '2°C – 8°C',
        nightTempC: '-6°C – 0°C',
        rainfallPattern: 'Dry cold spells with occasional ridge snowfall',
        suitability: 'Caution',
        summary: 'Clear mornings in December; icy tracks and freezing nights Jan–Feb.',
      },
    ],
    climateNote:
      'Historical climate guide for Singalila Ridge elevations (1,928 m – 3,636 m). Actual daily conditions vary year to year.',
  },

  singalila: {
    destinationId: 'singalila',
    recommendedMonths: 'March – May & October – November',
    avoidMonths: 'Mid-June – Mid-September (Monsoon Park Closure)',
    typicalTempSummary: 'Daytime 10°C to 18°C · Nighttime 1°C to 8°C',
    rainfallPattern:
      'Generally dry in autumn; light passing forest showers in late spring; intense monsoon downpours from mid-June to September.',
    highlights: [
      'Spring (Mar–May) fills oak and bamboo groves with red and pink rhododendrons.',
      'Autumn (Oct–Nov) keeps trails firm and ridgeline mornings crisp and clear.',
    ],
    weatherDifficulties: [
      'Thick mist rolls up from the Rammam valley in the afternoon even in good seasons.',
      'Wet stone pathways during pre-monsoon showers become slick on descents.',
      'Cold ridge winds between Tumling and Phalut require windproof outer shells.',
    ],
    seasons: [
      {
        season: 'Spring',
        months: 'Mar – May',
        dayTempC: '11°C – 18°C',
        nightTempC: '3°C – 8°C',
        rainfallPattern: 'Occasional passing mist & light showers',
        suitability: 'Prime',
        summary: 'Peak floral bloom and comfortable lower-ridge walking.',
      },
      {
        season: 'Monsoon',
        months: 'Jun – Sep',
        dayTempC: '12°C – 16°C',
        nightTempC: '7°C – 11°C',
        rainfallPattern: 'Heavy rain & leech activity in lower forests',
        suitability: 'Closed / Avoid',
        summary: 'Park closed mid-June to mid-September for conservation.',
      },
      {
        season: 'Autumn',
        months: 'Oct – Nov',
        dayTempC: '9°C – 16°C',
        nightTempC: '0°C – 6°C',
        rainfallPattern: 'Very low rain; bright morning light',
        suitability: 'Prime',
        summary: 'Dry forest paths and clear Himalayan sunrises.',
      },
      {
        season: 'Winter',
        months: 'Dec – Feb',
        dayTempC: '4°C – 10°C',
        nightTempC: '-4°C – 2°C',
        rainfallPattern: 'Mostly dry; sporadic frost & light snow above 3,000 m',
        suitability: 'Good',
        summary: 'Quiet winter ridge in December; cold winds Jan–Feb.',
      },
    ],
    climateNote:
      'Historical climate guide spanning lower sanctuary hamlets (~1,900 m) to upper ridge crests (~3,600 m).',
  },

  goechala: {
    destinationId: 'goechala',
    recommendedMonths: 'April – May & Late September – November',
    avoidMonths: 'June – Mid-September (Monsoon) & December – February (Deep Winter Snow)',
    typicalTempSummary: 'Daytime 4°C to 13°C · Nighttime -10°C to 2°C above 4,000 m',
    rainfallPattern:
      'Lower forests around Yuksom & Sachen stay humid year-round; snow/sleet flurries are possible above Dzongri even in April and October.',
    highlights: [
      'October–November offers the highest chance of unobstructed pre-dawn Kanchenjunga views.',
      'April–May blends snowfields at Lamuney with blossoming alpine valleys around Tshoka.',
    ],
    weatherDifficulties: [
      'Severe sub-zero overnight cold (-5°C to -12°C) at Thansing and Lamuney.',
      'Rapid cloud build-up after 9 AM and sudden sleet or hail squalls.',
      'Heavy monsoon rain swells Prek Chu tributaries and makes wooden log trails slippery.',
    ],
    seasons: [
      {
        season: 'Spring',
        months: 'Apr – May',
        dayTempC: '6°C – 14°C',
        nightTempC: '-6°C – 2°C',
        rainfallPattern: 'Light snow higher up; misty afternoon rain below',
        suitability: 'Prime',
        summary: 'Rich flora below treeline and lingering snow above Samiti Lake.',
      },
      {
        season: 'Monsoon',
        months: 'Jun – Mid-Sep',
        dayTempC: '10°C – 16°C',
        nightTempC: '2°C – 8°C',
        rainfallPattern: 'Heavy sustained valley rain & poor peak visibility',
        suitability: 'Closed / Avoid',
        summary: 'Slick trails, leeches in lower forests, and frequent cloud whiteouts.',
      },
      {
        season: 'Autumn',
        months: 'Late Sep – Nov',
        dayTempC: '4°C – 12°C',
        nightTempC: '-10°C – 0°C',
        rainfallPattern: 'Dry crisp air; clear pre-dawn skies',
        suitability: 'Prime',
        summary: 'Most reliable photography window with dry trails and cold nights.',
      },
      {
        season: 'Winter',
        months: 'Dec – Mar',
        dayTempC: '-4°C – 5°C',
        nightTempC: '-15°C – -5°C',
        rainfallPattern: 'Heavy snow accumulation blocking high passes',
        suitability: 'Closed / Avoid',
        summary: 'High camps buried under snow; normally inaccessible beyond Dzongri.',
      },
    ],
    climateNote:
      'Historical climate guide for high campsites (3,800 m – 4,600 m). Temperatures drop sharply compared to Yuksom base (1,780 m).',
  },

  dzongri: {
    destinationId: 'dzongri',
    recommendedMonths: 'March – May & October – November',
    avoidMonths: 'June – Mid-September (Monsoon) & January – February (Deep Snow)',
    typicalTempSummary: 'Daytime 6°C to 15°C · Nighttime -5°C to 4°C at Dzongri Camp',
    rainfallPattern:
      'Pre-monsoon afternoon mist arrives from late May onward; October–November remains mostly dry and crisp.',
    highlights: [
      'April–May brings vibrant alpine rhododendrons between Tshoka and Phedang.',
      'October–November delivers razor-sharp sunrise panoramas from Dzongri Top (4,200 m).',
    ],
    weatherDifficulties: [
      'Freezing pre-dawn windchill during the ascent to Dzongri Top.',
      'Afternoon fog frequently blankets Phedang and Deorali ridge.',
      'Steep forest stairs stay damp and slick after rain.',
    ],
    seasons: [
      {
        season: 'Spring',
        months: 'Mar – May',
        dayTempC: '7°C – 15°C',
        nightTempC: '-4°C – 3°C',
        rainfallPattern: 'Light afternoon showers / high-altitude flurries',
        suitability: 'Prime',
        summary: 'Blooming rhododendrons and snow-patched viewpoints.',
      },
      {
        season: 'Monsoon',
        months: 'Jun – Mid-Sep',
        dayTempC: '10°C – 16°C',
        nightTempC: '4°C – 9°C',
        rainfallPattern: 'Sustained rainfall & persistent valley cloud',
        suitability: 'Closed / Avoid',
        summary: 'Limited mountain visibility and slippery boardwalk logs.',
      },
      {
        season: 'Autumn',
        months: 'Oct – Nov',
        dayTempC: '6°C – 14°C',
        nightTempC: '-6°C – 2°C',
        rainfallPattern: 'Mostly dry and settled',
        suitability: 'Prime',
        summary: 'Clear mornings with dependable mountain panoramas.',
      },
      {
        season: 'Winter',
        months: 'Dec – Feb',
        dayTempC: '0°C – 7°C',
        nightTempC: '-12°C – -3°C',
        rainfallPattern: 'Snowfall closes upper trails Jan–Feb',
        suitability: 'Caution',
        summary: 'Possible only in early December before heavy snow settles.',
      },
    ],
    climateNote:
      'Historical climate guide for Dzongri Camp & Top (4,020 m – 4,200 m) inside Khangchendzonga National Park.',
  },

  hampta: {
    destinationId: 'hampta',
    recommendedMonths: 'Mid-June – Mid-September (Summer / Post-Snowmelt Window)',
    avoidMonths: 'November – May (Heavy Snow Closure across Pass & Chhatru Road)',
    typicalTempSummary: 'Daytime 10°C to 18°C · Nighttime -2°C to 6°C at Balu Ka Ghera & Shea Goru',
    rainfallPattern:
      'Kullu side receives active summer/monsoon rain Jul–Aug while Lahaul side (Shea Goru & Chhatru) sits in a drier rain-shadow zone.',
    highlights: [
      'Late June offers dramatic snow bridges and white winter walls around Hampta Pass.',
      'July–August turns Jobra and Chika meadows emerald green with alpine wildflowers.',
      'September brings calmer skies and crisp views toward Chandratal.',
    ],
    weatherDifficulties: [
      'Afternoon snowmelt swells glacial streams near Jwara and Shea Goru.',
      'Monsoon landslides along the Manali–Gramphu–Chhatru highway can delay road exits.',
      'Cold dry winds drop temperatures rapidly at Shea Goru after sunset.',
    ],
    seasons: [
      {
        season: 'Early Summer',
        months: 'Mid-Jun – Early Jul',
        dayTempC: '10°C – 17°C',
        nightTempC: '-2°C – 4°C',
        rainfallPattern: 'Moderate sunshine; snow patches near the pass',
        suitability: 'Prime',
        summary: 'Classic snow-wall crossover contrast between Kullu and Lahaul.',
      },
      {
        season: 'Monsoon Valley',
        months: 'Mid-Jul – Aug',
        dayTempC: '11°C – 18°C',
        nightTempC: '2°C – 7°C',
        rainfallPattern: 'Frequent showers on Kullu side; drier past the pass',
        suitability: 'Good',
        summary: 'Lush green pastures; monitor Kullu rain & road alerts closely.',
      },
      {
        season: 'Post-Monsoon',
        months: 'Sep',
        dayTempC: '9°C – 16°C',
        nightTempC: '-3°C – 3°C',
        rainfallPattern: 'Low rain, brisk autumn air, clear starry nights',
        suitability: 'Prime',
        summary: 'Golden meadows and lower stream levels before winter snow arrives.',
      },
      {
        season: 'Winter / Spring',
        months: 'Oct – May',
        dayTempC: '-5°C – 6°C',
        nightTempC: '-14°C – -4°C',
        rainfallPattern: 'Heavy snow closes pass and Chhatru access road',
        suitability: 'Closed / Avoid',
        summary: 'Impassable for general trekking due to deep snowpack.',
      },
    ],
    climateNote:
      'Historical climate guide across the Pir Panjal crossover divide (2,980 m – 4,270 m).',
  },

  triund: {
    destinationId: 'triund',
    recommendedMonths: 'March – June & September – December',
    avoidMonths: 'July – August (Heavy Monsoon Showers) & Heavy Snow Storms Jan–Feb',
    typicalTempSummary: 'Daytime 12°C to 22°C · Nighttime 1°C to 10°C on the ridge',
    rainfallPattern:
      'Kangra Valley receives intense July–August monsoon rain; spring and autumn bring bright days with occasional late-afternoon thunderstorms.',
    highlights: [
      'March–June offers warm daylight ascents and refreshing evening breezes facing Dhauladhar.',
      'October–November delivers clean golden sunsets over Kangra Valley.',
      'December adds crisp winter air and light frost without deep trail blockage most weeks.',
    ],
    weatherDifficulties: [
      'Sudden afternoon thunderclouds and wind gusts build rapidly against the Dhauladhar wall.',
      'Slick stone steps along the final 22 curves during rain or winter black ice.',
      'Sharp night cooling on the open saddle even after warm daytime climbs.',
    ],
    seasons: [
      {
        season: 'Spring',
        months: 'Mar – Apr',
        dayTempC: '14°C – 21°C',
        nightTempC: '4°C – 9°C',
        rainfallPattern: 'Occasional passing spring showers',
        suitability: 'Prime',
        summary: 'Pleasant temperatures and snow-dusted Dhauladhar peaks.',
      },
      {
        season: 'Summer / Monsoon',
        months: 'May – Aug',
        dayTempC: '16°C – 24°C',
        nightTempC: '8°C – 13°C',
        rainfallPattern: 'Dry May–Jun; very heavy monsoon Jul–Aug',
        suitability: 'Caution',
        summary: 'May–June is great; avoid Jul–Aug during peak monsoon downpours.',
      },
      {
        season: 'Autumn',
        months: 'Sep – Nov',
        dayTempC: '13°C – 20°C',
        nightTempC: '3°C – 9°C',
        rainfallPattern: 'Clear dry skies after mid-September',
        suitability: 'Prime',
        summary: 'Ideal visibility, firm trails, and comfortable camping nights.',
      },
      {
        season: 'Winter',
        months: 'Dec – Feb',
        dayTempC: '5°C – 13°C',
        nightTempC: '-3°C – 3°C',
        rainfallPattern: 'Snowfall closes upper sections periodically Jan–Feb',
        suitability: 'Good',
        summary: 'Good in Dec; verify snow status & traction needs Jan–Feb.',
      },
    ],
    climateNote:
      'Historical climate guide for Triund Ridge (~2,850 m), which sits roughly 1,000 m colder than McLeod Ganj town.',
  },

  kedarkantha: {
    destinationId: 'kedarkantha',
    recommendedMonths: 'December – April (Snow Season) & May – June / Oct – Nov (Clear Trail)',
    avoidMonths: 'July – September (Heavy Garhwal Monsoon & Highway Delays)',
    typicalTempSummary: 'Daytime 2°C to 14°C (winter colder) · Nighttime -10°C to 3°C at Base Camp',
    rainfallPattern:
      'Western disturbances bring winter snow December–March; dry sunny spells prevail October–November and May.',
    highlights: [
      'Late December – March offers classic beginner-friendly pine forest snow trekking.',
      'April blends receding snow patches on the summit pyramid with milder camp nights.',
      'October–November showcases golden forest clearings without needing heavy snow traction.',
    ],
    weatherDifficulties: [
      'Biting windchill along the exposed final ridge below the 3,810 m summit.',
      'Icy compressed snow requires microspikes and gaiters Dec–Mar.',
      'Sub-zero camp nights (-5°C to -10°C) freeze unprotected water bottles.',
    ],
    seasons: [
      {
        season: 'Winter Snow',
        months: 'Dec – Feb',
        dayTempC: '0°C – 8°C',
        nightTempC: '-10°C – -3°C',
        rainfallPattern: 'Frequent snow spells & crisp clear post-storm mornings',
        suitability: 'Prime',
        summary: 'Peak snow trek season; requires microspikes, gaiters & -10°C gear.',
      },
      {
        season: 'Spring',
        months: 'Mar – May',
        dayTempC: '8°C – 16°C',
        nightTempC: '-2°C – 5°C',
        rainfallPattern: 'Snow melts below camp by April; pleasant days in May',
        suitability: 'Prime',
        summary: 'Snow summit in March–early April; green forest meadows by May.',
      },
      {
        season: 'Monsoon',
        months: 'Jul – Sep',
        dayTempC: '12°C – 18°C',
        nightTempC: '6°C – 11°C',
        rainfallPattern: 'Heavy rain & Uttarakhand hill-road landslide disruptions',
        suitability: 'Closed / Avoid',
        summary: 'Muddy steep descents and unreliable mountain road access.',
      },
      {
        season: 'Autumn',
        months: 'Oct – Nov',
        dayTempC: '9°C – 16°C',
        nightTempC: '-2°C – 4°C',
        rainfallPattern: 'Dry, bright, high-clarity mountain mornings',
        suitability: 'Prime',
        summary: 'Clear summit views and dry walking conditions before winter.',
      },
    ],
    climateNote:
      'Historical climate guide for Kedarkantha Base Camp & Summit (3,425 m – 3,810 m) in Govind Wildlife Sanctuary.',
  },

  valley: {
    destinationId: 'valley',
    recommendedMonths: 'Mid-July – Mid-September (Bloom Season) & June / Early October (Quiet Shoulder)',
    avoidMonths: 'November – May (National Park Closed & Deep Snowpack)',
    typicalTempSummary: 'Daytime 12°C to 18°C · Nighttime 4°C to 9°C at Ghangaria',
    rainfallPattern:
      'Peak wildflower bloom depends directly on monsoon moisture (Jul–Aug); expect daily mist or passing drizzle along the Pushpawati valley.',
    highlights: [
      'Mid-July to mid-August reveals the highest diversity of Himalayan alpine wildflowers.',
      'September brings clearing skies, emerald hillsides, and crisper waterfalls.',
      'June offers lingering snow bridges across side streams with early blossoms.',
    ],
    weatherDifficulties: [
      'Frequent rain requires reliable waterproof shell jackets, pants, and dry bags.',
      'Monsoon rockfalls or road blocks can occur along the Rishikesh–Joshimath–Govindghat NH-7 highway.',
      'Dense mist can hide upper valley walls during mid-day.',
    ],
    seasons: [
      {
        season: 'Early Opening',
        months: 'Jun',
        dayTempC: '13°C – 19°C',
        nightTempC: '4°C – 9°C',
        rainfallPattern: 'Light pre-monsoon showers; melting snow patches',
        suitability: 'Good',
        summary: 'Park opens June 1; quiet trails and early seasonal flowers.',
      },
      {
        season: 'Peak Bloom (Monsoon)',
        months: 'Jul – Aug',
        dayTempC: '12°C – 17°C',
        nightTempC: '6°C – 10°C',
        rainfallPattern: 'Regular mist & moderate monsoon showers',
        suitability: 'Prime',
        summary: 'Hundreds of wildflower species in full bloom; bring full rain protection.',
      },
      {
        season: 'Post-Monsoon',
        months: 'Sep – Oct',
        dayTempC: '9°C – 15°C',
        nightTempC: '1°C – 6°C',
        rainfallPattern: 'Tapering rain, crisp air, autumn golden hues in October',
        suitability: 'Prime',
        summary: 'Clearer skies in September before the park closes around late October.',
      },
      {
        season: 'Winter',
        months: 'Nov – May',
        dayTempC: '-3°C – 6°C',
        nightTempC: '-12°C – -2°C',
        rainfallPattern: 'Heavy winter snow seals the valley floor',
        suitability: 'Closed / Avoid',
        summary: 'National Park remains officially closed throughout winter and spring.',
      },
    ],
    climateNote:
      'Historical climate guide for Ghangaria (3,049 m) and Valley of Flowers meadow (3,500 m – 3,658 m). Park generally opens Jun–Oct only.',
  },
};
