export interface Announcement {
  _id: string;
  title: string;
  body: string;
  imageUrl?: string;
  badge: 'news' | 'sale' | 'event' | 'update' | 'feature';
  link?: string;
  important?: boolean;
  published?: boolean;
  publishedAt?: string;
  createdAt: string;
  read?: boolean;
}

export interface DiscoveryGame {
  _id: string;
  slug: string;
  title: string;
  shortDescription: string;
  coverUrl: string;
  bannerUrl?: string;
  screenshots?: { url: string }[];
  trailerUrl?: string;
  developer: string;
  publisher: string;
  releaseDate: string;
  categorySlugs: string[];
  tags: string[];
  price: number;
  discountPercent: number;
  isFree: boolean;
  ratingAvg?: number;
  ratingCount?: number;
  positivePercent?: number;
  platforms?: string[];
}

export interface RecSection {
  title: string;
  reason: string;
  games: DiscoveryGame[];
}

export interface DownloadItem {
  gameId: string;
  slug: string;
  title: string;
  coverUrl: string;
  acquiredVia: string;
  acquiredAt?: string;
  status: 'not_installed' | 'queued' | 'installing' | 'installed' | 'update_available';
  installDir: string;
  installedAt?: string | null;
  notes: string;
}
