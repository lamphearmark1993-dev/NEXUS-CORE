export type NexusThemeId = "nebula" | "aurora" | "obsidian" | "cyberpunk" | "solar_flare" | "deep_ocean" | "minimal_light" | "retro_terminal";
export interface NexusTheme {
  id: NexusThemeId;
  name: string;
  tagline: string;
  mode: "dark" | "light";
  colors: {
    background: string; surface: string; surfaceRaised: string; text: string; muted: string;
    primary: string; secondary: string; accent: string; success: string; warning: string; danger: string;
    border: string; glow: string;
  };
  effects: { radius: "soft" | "sharp" | "pill"; motion: "subtle" | "expressive" | "reduced"; texture: "none" | "stars" | "grain" | "grid" };
}
export const nexusThemes: readonly NexusTheme[] = [
  { id:"nebula", name:"Nebula Command", tagline:"The signature NEXUS experience — cosmic, premium and focused.", mode:"dark",
    colors:{background:"#080B18",surface:"#11182B",surfaceRaised:"#19233D",text:"#F4F6FF",muted:"#9AA7C2",primary:"#8B7CFF",secondary:"#4CC9F0",accent:"#F472B6",success:"#39D98A",warning:"#F6C76A",danger:"#FF647C",border:"#293653",glow:"#7667FF"},
    effects:{radius:"soft",motion:"subtle",texture:"stars"} },
  { id:"aurora", name:"Aurora Glass", tagline:"Glowing northern-light gradients with translucent surfaces.", mode:"dark",
    colors:{background:"#071B20",surface:"#0D292E",surfaceRaised:"#143B3D",text:"#E9FFFA",muted:"#91B9B2",primary:"#53E0C1",secondary:"#70B7FF",accent:"#B9A0FF",success:"#59DDA5",warning:"#FFD37B",danger:"#FF7D91",border:"#24504F",glow:"#4AE0BD"},
    effects:{radius:"soft",motion:"expressive",texture:"grain"} },
  { id:"obsidian", name:"Obsidian Studio", tagline:"Quiet luxury, graphite surfaces and restrained metallic accents.", mode:"dark",
    colors:{background:"#101112",surface:"#191B1D",surfaceRaised:"#24272A",text:"#F5F3EF",muted:"#A6A39D",primary:"#D5B779",secondary:"#A8B2BD",accent:"#F0D9A5",success:"#7BC69B",warning:"#E8BD6D",danger:"#E27D78",border:"#383B3E",glow:"#B89A5D"},
    effects:{radius:"soft",motion:"reduced",texture:"grain"} },
  { id:"cyberpunk", name:"Cyberpunk Neon", tagline:"High-energy neon accents for creative and developer workflows.", mode:"dark",
    colors:{background:"#10091B",surface:"#1B102A",surfaceRaised:"#29153A",text:"#FFF3FF",muted:"#B6A0C5",primary:"#FF4FD8",secondary:"#42E8FF",accent:"#C4FF4D",success:"#7DFF9B",warning:"#FFE66D",danger:"#FF5277",border:"#48265C",glow:"#FF4FD8"},
    effects:{radius:"sharp",motion:"expressive",texture:"grid"} },
  { id:"solar_flare", name:"Solar Flare", tagline:"Warm amber, copper and deep-space contrast.", mode:"dark",
    colors:{background:"#1A100D",surface:"#281A15",surfaceRaised:"#38241B",text:"#FFF4E9",muted:"#C4A997",primary:"#FF9A45",secondary:"#F2C46D",accent:"#FF6B5E",success:"#8DD49B",warning:"#FFD166",danger:"#FF6B6B",border:"#593A2B",glow:"#FF8A3D"},
    effects:{radius:"soft",motion:"subtle",texture:"grain"} },
  { id:"deep_ocean", name:"Deep Ocean", tagline:"Calm blue interfaces designed for long technical sessions.", mode:"dark",
    colors:{background:"#061321",surface:"#0B2034",surfaceRaised:"#12304A",text:"#EAF5FF",muted:"#8FAFC8",primary:"#45A9FF",secondary:"#42D6D0",accent:"#7D9CFF",success:"#53D6A0",warning:"#F4C66A",danger:"#FF7185",border:"#23445F",glow:"#258CEB"},
    effects:{radius:"soft",motion:"subtle",texture:"none"} },
  { id:"minimal_light", name:"Minimal Light", tagline:"Bright, crisp and distraction-free for business and writing.", mode:"light",
    colors:{background:"#F5F7FB",surface:"#FFFFFF",surfaceRaised:"#EEF2F8",text:"#172033",muted:"#667085",primary:"#4F46E5",secondary:"#087EAA",accent:"#B4539A",success:"#168454",warning:"#A86B08",danger:"#C53B50",border:"#D9E0EA",glow:"#B8B7FF"},
    effects:{radius:"soft",motion:"reduced",texture:"none"} },
  { id:"retro_terminal", name:"Retro Terminal", tagline:"A modern green-phosphor command deck for engineering mode.", mode:"dark",
    colors:{background:"#050B08",surface:"#0A1510",surfaceRaised:"#102219",text:"#D9FFE7",muted:"#80A993",primary:"#5CFF9A",secondary:"#A8F0C0",accent:"#E4FF75",success:"#5CFF9A",warning:"#FFD166",danger:"#FF6B6B",border:"#234B35",glow:"#3CFF83"},
    effects:{radius:"sharp",motion:"reduced",texture:"grid"} }
] as const;
export const DEFAULT_NEXUS_THEME: NexusThemeId = "nebula";
export function getNexusTheme(id: string): NexusTheme {
  return nexusThemes.find((theme) => theme.id === id) ?? nexusThemes.find((theme) => theme.id === DEFAULT_NEXUS_THEME)!;
}
