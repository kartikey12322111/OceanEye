
export enum Page {
    HOME,
    MAP,
    NEWS,
    ANALYTICS,
    LOGIN,
    SIGNUP,
    PROFILE,
    GOVERNMENT_ALERTS,
    LEADERBOARD,
    ACTIVITY,
    SETTINGS,
}

export interface UserPreferences {
    emailAlerts: boolean;
    browserAlerts: boolean;
    proximityRadiusKm: number;
}

export interface ActivityEvent {
    kind: 'reported' | 'status';
    at: string;
    reportId: string;
    reportType: string;
    severity: number;
    status?: string;
    note?: string;
    by?: string;
}

export interface Badge {
    id: string;
    name: string;
    description: string;
    icon: string;
    earned: boolean;
}

export interface Contribution {
    points: number;
    totalReports: number;
    verifiedReports: number;
    resolvedReports: number;
    acknowledgedReports: number;
    rank: number | null;
    totalContributors: number;
    badges: Badge[];
}

export interface LeaderboardEntry {
    rank: number;
    userId: string;
    name: string;
    points: number;
    reports: number;
    verified: number;
    resolved: number;
    acknowledged: number;
}

export enum HazardType {
    OIL_SPILL = 'Oil Spill',
    DEBRIS = 'Debris',
    POLLUTION = 'Pollution',
    OTHER = 'Other',
}

export type HazardStatus = 'Open' | 'Investigating' | 'Verified' | 'Resolved';

export const HAZARD_STATUSES: HazardStatus[] = ['Open', 'Investigating', 'Verified', 'Resolved'];

export interface StatusHistoryEntry {
    status: HazardStatus;
    note?: string;
    changedBy?: { name?: string; email?: string } | string | null;
    changedAt: string;
}

// // Pages can be represented as string literal union type
// export type Page = "HOME" | "MAP" | "NEWS" | "ANALYTICS";

// // Hazard types also converted to string literal union type
// export type HazardType = "OIL_SPILL" | "DEBRIS" | "POLLUTION" | "OTHER";

export interface HazardReport {
    id: number;
    type: HazardType;
    location: {
        lat: number;
        lng: number;
    };
    severity: number;
    description: string;
    reportedBy: string;
    timestamp: string;
    /** Raw ISO timestamp (for reliable date filtering/sorting; `timestamp` is a localized display string). */
    reportedAt?: string;
    imageUrl: string;
    verified: boolean;
    verificationCount?: number;
    flaggedCount?: number;
    userVerified?: boolean;
    verificationStatus?: 'unverified' | 'ai-verified' | 'admin-verified';
    verifiedBy?: string;
    verifiedAt?: string;
    status?: HazardStatus;
    statusHistory?: StatusHistoryEntry[];
}

export interface NewsArticle {
    id: number | string;
    title: string;
    summary: string;
    imageUrl: string;
    category: string;
    date: string;
    source?: 'hazard-report' | 'rss-feed';
    verificationStatus?: 'unverified' | 'ai-verified' | 'admin-verified' | null;
    sourceUrl?: string;
    hazardReportId?: string | null;
}

export interface MentionData {
    name: string;
    mentions: number;
}

export interface PlatformData {
    name: string;
    value: number;
}

export interface SocialMediaReport {
    id: number;
    platform: 'Twitter' | 'Reddit';
    user: string;
    text: string;
    location: {
        lat: number;
        lng: number;
    };
    timestamp: string;
    userAvatar: string;
}

export interface User {
    id: string;
    name: string;
    email: string;
    role?: 'user' | 'admin';
    createdAt?: string;
}
