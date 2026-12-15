export interface User {
  id: string;
  _id?: string; // lean API responses use Mongo's _id; publicProfile uses id
  username: string;
  displayName: string;
  avatarUrl?: string;
  bannerUrl?: string;
  bio?: string;
  country?: string;
  role: 'user' | 'admin';
  createdAt?: string;
  lastActiveAt?: string;
  email?: string;
  emailVerified?: boolean;
  privacy?: { libraryPublic: boolean; friendsListPublic: boolean; profilePublic: boolean };
  notificationPrefs?: Record<string, boolean>;
  reviewCount?: number;
  postCount?: number;
  online?: boolean;
  mutualFriends?: number;
}

export interface Game {
  _id: string;
  slug: string;
  title: string;
  shortDescription: string;
  description?: string;
  coverUrl: string;
  bannerUrl?: string;
  screenshots: { url: string }[];
  trailerUrl?: string;
  trailerYouTubeId?: string;
  videos?: { title: string; youtubeId: string; kind?: string; channel?: string }[];
  sysRequirements?: {
    min?: { os?: string; processor?: string; memory?: string; graphics?: string; storage?: string };
    rec?: { os?: string; processor?: string; memory?: string; graphics?: string; storage?: string };
  };
  downloadSizeGb?: number | null;
  developer: string;
  publisher: string;
  releaseDate: string;
  categorySlugs: string[];
  tags: string[];
  platforms: string[];
  price: number;
  discountPercent: number;
  isFree: boolean;
  singlePlayer?: boolean;
  multiplayer?: boolean;
  featured?: boolean;
  trending?: boolean;
  available?: boolean;
  ownersCount?: number;
  ratingAvg?: number;
  ratingCount?: number;
  positivePercent?: number;
  editions?: { name: string; price: number; discountPercent: number; perks: string[] }[];
  launcher?: { type: string; url: string } | null;
  acquiredVia?: string;
  pricePaid?: number;
  playtimeMinutes?: number;
  lastPlayedAt?: string;
  completion?: string;
  notes?: string;
  favourite?: boolean;
  addedAt?: string;
}

export interface Review {
  _id: string;
  game: string | { _id: string; slug: string; title: string };
  user: User;
  rating: number;
  body: string;
  verifiedOwner: boolean;
  helpfulCount: number;
  helpfulBy: string[];
  createdAt: string;
  reported?: boolean;
}

export interface CartSummary {
  items: {
    gameId: string;
    slug: string;
    title: string;
    coverUrl: string;
    edition: string;
    unitPrice: number;
    originalPrice: number;
    discountPercent: number;
    isFree: boolean;
  }[];
  subtotal: number;
  itemDiscount: number;
  coupon: { code: string; type?: string; value?: number; description?: string; error?: string } | null;
  couponDiscount: number;
  tax: number;
  total: number;
  count: number;
}

export interface Order {
  _id: string;
  orderNumber: string;
  invoiceNumber?: string;
  items: { game: { slug: string; coverUrl: string } | null; title: string; edition: string; unitPrice: number; originalPrice: number; discountPercent: number }[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  couponDiscount: number;
  tax: number;
  total: number;
  billing: { fullName: string; email: string; address: string; city?: string; state?: string; country: string; pincode?: string };
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  payment: { method?: string; status: string; transactionId?: string; failureReason?: string };
  createdAt: string;
  user?: { username: string; displayName: string; avatarUrl?: string };
}

export interface Notification {
  _id: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  name: string;
  participants: (User & { online?: boolean })[];
  lastMessage?: { body: string; sender: string; createdAt: string; image?: string };
  lastReadAt?: string;
  updatedAt: string;
}

export interface ChatMessage {
  _id: string;
  conversation: string;
  sender: User | string;
  body: string;
  image?: string;
  createdAt: string;
  readBy: string[];
}

export interface Post {
  _id: string;
  author: User;
  body: string;
  images?: string[];
  game?: { _id: string; slug: string; title: string } | null;
  likes: string[];
  likeCount?: number;
  liked?: boolean;
  shareCount: number;
  commentCount: number;
  createdAt: string;
}

export interface Discussion {
  _id: string;
  game?: string;
  author: User;
  title: string;
  body: string;
  category: string;
  pinned?: boolean;
  locked?: boolean;
  upvotes: string[];
  replyCount: number;
  createdAt: string;
}

export interface Group {
  _id: string;
  slug: string;
  name: string;
  description: string;
  coverUrl?: string;
  owner: User;
  admins: string[];
  members: User[] | string[];
  memberCount?: number;
  game?: { _id: string; slug: string; title: string; coverUrl?: string } | null;
  createdAt: string;
}
