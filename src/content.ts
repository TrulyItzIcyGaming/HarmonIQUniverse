export type Channel = "music" | "gaming" | "side-quest";
export type Link = { label: string; url: string };
type Division = {
  id: Channel;
  name: string;
  label: string;
  topic: string;
  summary: string;
  motto?: string;
  notes: [string, string][];
  links: Link[];
};
export const channels: Division[] = [
  {
    id: "music",
    name: "Truly HarmonIQ",
    label: "Music",
    topic: "Music",
    summary:
      "I turn emotion into structure and chaos into sound. Truly HarmonIQ is where I listen for the connection between the two.",
    motto: "Remember, Stay HarmonIQ.",
    notes: [
      [
        "Composition",
        "Sometimes a feeling has a rhythm before it has a name. I’m interested in what happens when I follow that rhythm all the way into a song.",
      ],
      [
        "In production",
        "Technology gives me a way to take a sound apart. The harder decision is knowing which rough edges to keep.",
      ],
    ],
    links: [],
  },
  {
    id: "gaming",
    name: "ItzIcyHere",
    label: "Gaming",
    topic: "Gaming",
    summary:
      "A place for Minecraft builds, multiplayer stories and experiments that start with a simple question. What happens if we try this?",
    motto: "Stay Cool, Stay Curious.",
    notes: [
      [
        "Minecraft",
        "A blank world leaves room for a build to turn into a story. I like the part where the original plan changes.",
      ],
      [
        "Playing together",
        "Another player sees a different use for the same block. That’s what draws me to multiplayer projects and sharing the experience with a community.",
      ],
    ],
    links: [],
  },
  {
    id: "side-quest",
    name: "HarmonIQ Side Quest",
    label: "Side Quest",
    topic: "Film & discussion",
    summary:
      "Documentaries, conversations and essays about the people behind creative work and the questions that stay with them.",
    notes: [
      [
        "Conversations",
        "What changed your mind halfway through making something? That’s the kind of question I want to sit with in an artist interview.",
      ],
      [
        "Behind the scenes",
        "A cut scene, an abandoned sketch, a long pause before an answer. I’m curious about what gets left out when we tell the story of a finished piece.",
      ],
    ],
    links: [],
  },
];
export const profile = {
  email: "harmoniqyt@gmail.com",
  socials: [] as Link[],
  bio: "",
  topics: [
    "Business inquiries",
    "Collaborations",
    "Interviews",
    "Creative projects",
    "General inquiries",
  ],
};
export const stores = {
  "Official merchandise": {
    provider: "Printful Quick Stores",
    url: "",
    description:
      "Clothing, prints and accessories inspired by the three channels.",
  },
  "Physical music": {
    provider: "elasticStage",
    url: "",
    description: "Truly HarmonIQ recordings on vinyl and CD.",
  },
};
export type Entry = {
  published: boolean;
  featured?: boolean;
  slug: string;
  title: string;
  summary: string;
  image?: string;
  alt?: string;
  channel: Channel;
  body?: string[];

  id?: number;
  duration?: string;
  live?: boolean;
  embeddable?: boolean;
  publishedAt?: string;
  links?: Link[];
  youtube?: string;
  spotify?: string;
  date?: string;
  accent?: string;
} & (
  | {
      kind: "release";
      format: "Album" | "Single" | "EP";
      date: string;
      tracks: {
        title: string;
        lyrics?: string;
        duration?: string;
        artist?: string;
      }[];
    }
  | { kind: "project" | "video" | "article"; format: string }
  | {
      kind: "product";
      division: keyof typeof stores;
      price: string;
      url: string;
      release?: string;
      collection?: string;
      available?: boolean;
      images?: string[];
      category?: string;
    }
);
export const entries: Entry[] = [];
export const announcements: {
  published: boolean;
  date: string;
  title: string;
  text: string;
  link?: Link;
}[] = [];
import platforms from "../data/platforms.json";
import manual from "../data/editorial.json";
profile.socials = platforms.socials;
for (const c of channels)
  c.links.unshift({
    label: "YouTube",
    url: "https://www.youtube.com/channel/" + platforms.youtube[c.id],
  });
channels[0].links.push(
  {
    label: "Apple Music",
    url: "https://music.apple.com/us/artist/truly-harmoniq/" + platforms.apple,
  },
  {
    label: "Spotify",
    url: "https://open.spotify.com/artist/" + platforms.spotify,
  },
  {
    label: "YouTube Music",
    url: "https://music.youtube.com/channel/" + platforms.youtubeMusic,
  },
  {
    label: "Amazon Music",
    url:
      "https://music.amazon.com/artists/" +
      platforms.amazon +
      "/truly-harmoniq",
  },
);
for (const [division, url] of Object.entries(manual.storefronts))
  if (division in stores && typeof url === "string")
    stores[division as keyof typeof stores].url = url;
entries.push(
  ...manual.products.map(
    (p) => ({ ...(p as object), kind: "product" }) as Entry,
  ),
);
export function avatar(id: Channel) {
  return (
    "https://yt3.googleusercontent.com/" +
    platforms.avatars[id] +
    "=s900-c-k-c0x00ffffff-no-rj"
  );
}
