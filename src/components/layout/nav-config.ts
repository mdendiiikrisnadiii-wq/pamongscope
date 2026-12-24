import {
  BadgeCheck, Bookmark, ClipboardCheck, Columns3, Compass, Database, FileClock, FileSearch, FileStack,
  FileText, FileUp, FolderTree, Gauge, History, LayoutDashboard, ScanSearch, Settings2, ShieldCheck,
  SlidersHorizontal, Tags, UserCog, Users, type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean };
export type NavGroup = { label?: string; items: NavItem[] };

export const USER_NAV: NavGroup[] = [
  {
    items: [
      { href: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
      { href: "/app/matcher", label: "AI Journal Matcher", icon: ScanSearch },
      { href: "/app/journals", label: "Journal Explorer", icon: Compass },
      { href: "/app/accreditation", label: "SINTA & Accreditation", icon: BadgeCheck },
      { href: "/app/compare", label: "Journal Comparison", icon: Columns3 },
    ],
  },
  {
    label: "Ruang kerja saya",
    items: [
      { href: "/app/saved", label: "My Saved Journals", icon: Bookmark },
      { href: "/app/analyses", label: "My Article Analysis", icon: FileText },
      { href: "/app/profile", label: "Profile Settings", icon: UserCog },
    ],
  },
];

export const ADMIN_NAV: NavGroup[] = [
  { items: [{ href: "/admin", label: "Admin Dashboard", icon: Gauge, exact: true }] },
  {
    label: "SK Akreditasi",
    items: [
      { href: "/admin/documents", label: "SK Document Management", icon: FileStack, exact: true },
      { href: "/admin/documents/upload", label: "Upload SK Akreditasi", icon: FileUp },
      { href: "/admin/processing", label: "AI Document Processing", icon: FileClock },
      { href: "/admin/review", label: "Extraction Review", icon: FileSearch },
    ],
  },
  {
    label: "Database Jurnal",
    items: [
      { href: "/admin/journals", label: "Journal Database", icon: Database },
      { href: "/admin/accreditations", label: "Accreditation Management", icon: BadgeCheck },
      { href: "/admin/metadata", label: "Journal Metadata", icon: SlidersHorizontal },
      { href: "/admin/categories", label: "Journal Categories", icon: Tags },
    ],
  },
  {
    label: "Kontrol",
    items: [
      { href: "/admin/verification", label: "Verification Center", icon: ClipboardCheck },
      { href: "/admin/users", label: "User Management", icon: Users },
      { href: "/admin/audit", label: "Audit Logs", icon: History },
    ],
  },
  {
    label: "Sistem",
    items: [
      { href: "/admin/settings", label: "Application Settings", icon: Settings2 },
      { href: "/admin/ai", label: "AI Configuration", icon: ShieldCheck },
    ],
  },
];

export const ADMIN_EXTRA_ICON = FolderTree;
