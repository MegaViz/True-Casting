/** Choices for the company onboarding "Your work" and "Preferences" steps (codes match the API). */
export const HIRING_TYPES = [
  { value: "BRAND_CAMPAIGNS", label: "Brand campaigns" },
  { value: "FILM_OTT", label: "Film & OTT" },
  { value: "AD_COMMERCIALS", label: "Ad commercials" },
  { value: "SOCIAL_CONTENT", label: "Social content" },
  { value: "MODELING", label: "Modeling" },
  { value: "MUSIC_VIDEOS", label: "Music videos" },
  { value: "VOICE_OVER", label: "Voice-over" },
  { value: "PRODUCTION_CREW", label: "Production crew" },
] as const;

export const BUDGET_RANGES = [
  { value: "UNDER_25K", label: "Under ₹25K" },
  { value: "25K_2L", label: "₹25K–₹2L" },
  { value: "2L_10L", label: "₹2L–₹10L" },
  { value: "ABOVE_10L", label: "Above ₹10L" },
] as const;
