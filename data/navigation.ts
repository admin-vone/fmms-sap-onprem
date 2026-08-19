import type { NavigationItem } from "@/types/navigation"

export const navigation: NavigationItem[] = [
  {
    name: "Dashboard",
    href: "/",
    iconName: "Home",
  },
  // {
  //   name: "Feedback",
  //   href: "/feedback",
  //   iconName: "MessageSquare",
  // },
  {
    name: "Departments",
    href: "/departments",
    iconName: "Building2",
  },
  {
    name: "Employees",
    href: "/employees",
    iconName: "Users",
  },
  {
    name: "Shift Details",
    href: "/shift-details",
    iconName: "Calendar",
  },
  // {
  //   name: "Asset Types",
  //   href: "/asset-types",
  //   iconName: "Cog",
  // },
  {
    name: "Locations",
    href: "/locations",
    iconName: "MapPin",
  },
  {
    name: "Assets",
    href: "/assets", // Parent link, can lead to "All Assets" or a general assets overview
    iconName: "Package",
    subItems: [
      { name: "All Assets", href: "/assets", iconName: "Archive" }, // Or a more specific icon
      { name: "Facilities", href: "/assets/facilities", iconName: "Building" }, // Example, choose appropriate icons
      { name: "Products", href: "/assets/products", iconName: "ShoppingCart" },
      { name: "Equipment", href: "/assets/equipment", iconName: "HardHat" },
      { name: "Tools", href: "/assets/tools", iconName: "Tool" },
    ],
  },
  {
    name: "Parts Inventory",
    href: "/parts",
    iconName: "Wrench",
  },
  {
    // SAP-mirrored stock, deliberately separate from Parts Inventory: SAP is the master for this
    // data and it is read-only here. Hidden when SAP_INTEGRATION_ENABLED is off — see
    // components/app-sidebar.tsx, which filters it out via the /api/sap/stock enabled flag.
    name: "SAP Parts",
    href: "/sap-parts",
    iconName: "Boxes",
  },
  {
    name: "Maintenance",
    href: "/maintenance",
    iconName: "Settings2",
  },
  {
    name: "Tickets",
    href: "/tickets",
    iconName: "FileText",
  },
  {
    name: "Inventory Transaction",
    href: "/stock-history",
    iconName: "Archive",
  },
  {
    name: "Reports",
    href: "/reports",
    iconName: "BarChart3",
  },
  {
    // Visible to every role: the API scopes what each one sees (own department for a normal user
    // and a department admin, everything for a super admin), so there is nothing to gate here.
    name: "Activity Log",
    href: "/activity-log",
    // ⚠️ iconName must exist in utils/icons.ts — getIcon() falls back to Package silently, which is
    // why "Daily Log Activities" (iconName: ClipboardList, not in the map) shows a box today.
    iconName: "ScrollText",
  },
  {
    name: "Team Calendar",
    href: "/calendar",
    iconName: "CalendarDays",
  },
  {
    name: "Safety Inspection",
    href: "/safety-inspection",
    iconName: "Shield",
  },
  {
    // The shared library of reusable checklist lines that the maintenance and safety inspection
    // schedule forms pick from. Visible to every role: the API scopes it to the caller's department,
    // and only admins can rename or delete, so there is nothing to gate here.
    name: "Checklists",
    href: "/checklists",
    iconName: "ListChecks",
  },
  {
    name: "Meeting Minutes",
    href: "/meeting-minutes",
    iconName: "Calendar",
  },
  {
    name: "Daily Log Activities",
    href: "/daily-log-activities",
    iconName: "ClipboardList",
  },
  {
    name: "Notice Board",
    href: "/notice-board",
    iconName: "Settings2",
  },
  {
    name: "Department Chat",
    href: "/chat",
    iconName: "Users",
  },
  {
    name: "Notifications",
    href: "/notifications",
    iconName: "Bell",
  },
  {
    name: "Settings",
    href: "/settings",
    iconName: "Settings",
  },
  // {
  //   name: "Profile",
  //   href: "/profile",
  //   iconName: "UserCog",
  // },
]
