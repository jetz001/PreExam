/**
 * Rich, long-form AI background prompt library for Landing Hero Cards.
 * Provides 50 distinct prompt variations per section (150 total) so admins
 * always have fresh ideas when generating 16:9 hero banners.
 */

const JOBS_SCENES = [
  'minimalist modern government glass office atrium bathed in soft daylight',
  'prestigious Bangkok civic skyline softly blurred in the far right distance',
  'layered frosted glass ribbons curving gracefully across the right edge',
  'sunlit white marble lobby interior fading smoothly into airy bokeh',
  'silk wave ribbons with delicate shimmering dust drifting near the right corner',
  'aerial defocused modern urban boulevard lined with glass towers at dawn',
  'minimalist paper-cut topographic waves with subtle foil edge highlights',
  'bright contemporary coworking atrium with tall arched windows and indoor greenery',
  'floating translucent acrylic panels refracting soft prismatic light caustics',
  'luminous pastel aurora bands sweeping gently upward on the right side',
];

const JOBS_MOODS = [
  'blending crisp pure white on the left into royal purple, lavender mist, and warm champagne gold accents on the right',
  'color-graded with refined royal indigo, soft periwinkle, and airy ivory highlights fading cleanly into bright white on the left',
  'with subtle violet and sunrise amber rim lighting across smooth translucent surfaces and calm bright negative space on the left',
  'combining alabaster white, soft orchid, and muted plum gradients with delicate golden morning lens glow on the upper right',
  'in serene silver-white, amethyst silk, and cool slate-blue tones creating an inspiring public-service executive mood',
];

const GENERAL_SCENES = [
  'layered pastel paper-cut waves sweeping smoothly across the bottom and right edges',
  'warm golden bokeh light orbs gently defocused across the right side of the frame',
  'bright morning sky with wispy sunlit clouds and diagonal sunbeams radiating from upper right',
  'playful 3D matte geometric spheres, rounded arches, and frosted ribbons arranged on the right',
  'minimalist sunlit desk corner out of focus with soft window-blind light shadows',
  'soft watercolor wash with delicate cold-press paper grain texture fading brightly leftward',
  'shimmering silk fabric ripples floating weightlessly across the right half of the banner',
  'minimalist gradient landscape of rolling pastel hills bathed in cheerful morning light',
  'glowing translucent glass prisms dispersing soft warm caustic rays across alabaster stone',
  'clean modern botanical shadows of eucalyptus and fern leaves cast gently on a bright wall',
];

const GENERAL_MOODS = [
  'in sunny lemon yellow, warm golden honey, and creamy ivory tones with generous bright negative space on the left',
  'blending buttercup yellow, soft peach-orange, and crisp warm white for an energetic friendly editorial mood',
  'with radiant marigold, pale amber, and sunlit cream highlights creating a joyful welcoming news backdrop',
  'combining soft canary yellow, delicate coral blush, and bright alabaster glow with silky anti-banded gradients',
  'in cheerful apricot, warm champagne gold, and airy off-white tones with natural softbox daylight diffusion',
];

const SCHOLARSHIP_SCENES = [
  'international university campus skyline softly blurred on the far right horizon',
  'luminous translucent aurora waves drifting upward with tiny ascending golden sparkle motes',
  'bright serene library atrium bathed in cool skylight through tall floor-to-ceiling windows',
  'crisp layered paper-cut mountain peaks rising toward a hopeful bright horizon on the right',
  'elegant floating glass prism ribbons refracting subtle sky-blue and warm gold glints',
  'calm aerial view above a sea of soft sunlit clouds at golden sunrise',
  'minimalist geometric constellation lines and glowing nodes arcing gracefully upward on the right',
  'soft watercolor wash with fine paper grain and faint shimmering light flecks drifting upward',
  'radiant ocean-blue silk wave backdrop swept with cool morning skylight and soft mist',
  'minimalist modern glass observatory dome reflecting bright dawn sky colors in soft focus',
];

const SCHOLARSHIP_MOODS = [
  'blending luminous sky blue and serene powder white on the left into radiant royal blue and cerulean tones on the right',
  'color-graded with dreamy azure, soft cyan, and icy white negative space evoking global opportunity and optimism',
  'with crisp cobalt, periwinkle mist, and gentle golden sunrise beams piercing softly through translucent clouds',
  'in tranquil turquoise, bright sapphire, and clean pearl-white hues creating an inspiring academic aesthetic',
  'combining calm steel-sky blue, luminous frost white, and subtle champagne starlight flares for an aspirational mood',
];

const FINISHES = [
  'shallow depth of field, clean uncluttered left side for bold Thai headline text, ultra-detailed editorial graphic design, NO text, NO letters, NO people',
  'smooth studio lighting, generous bright negative space on the left for typography, crisp modern SaaS banner aesthetic, NO text, NO letters, NO people',
  'cinematic soft focus, balanced minimalist framing with high-contrast bright left zone for readability, high-resolution render, NO text, NO letters, NO people',
  'polished commercial wallpaper quality, airy open composition leaving left half calm for headline overlay, NO text, NO letters, NO people',
  'refined anti-banded gradient finish, crisp micro-texture, effortless left-side text clarity, studio-grade digital art, NO text, NO letters, NO people',
];

function buildPromptSet(scenes, moods) {
  const out = [];
  for (let s = 0; s < scenes.length; s++) {
    for (let m = 0; m < moods.length; m++) {
      const finish = FINISHES[(s + m) % FINISHES.length];
      out.push(`Wide 16:9 modern hero banner background featuring ${scenes[s]}, ${moods[m]}, ${finish}`);
    }
  }
  return out; // 10 x 5 = 50 distinct long-form prompts
}

export const RANDOM_BG_PROMPTS = {
  jobs: buildPromptSet(JOBS_SCENES, JOBS_MOODS),
  general: buildPromptSet(GENERAL_SCENES, GENERAL_MOODS),
  scholarship: buildPromptSet(SCHOLARSHIP_SCENES, SCHOLARSHIP_MOODS),
};

export const DEFAULT_BG_PROMPTS = {
  jobs: RANDOM_BG_PROMPTS.jobs[0],
  general: RANDOM_BG_PROMPTS.general[0],
  scholarship: RANDOM_BG_PROMPTS.scholarship[0],
};
