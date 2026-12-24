// Local test accounts only (created by global-setup against the local stack).
export const E2E_ADMIN = {
  email: "e2e.admin@pamongscope.test",
  password: "E2eAdminPass2026",
  name: "Admin Uji E2E",
  role: "admin" as const,
  userType: "lainnya",
};

export const E2E_USER = {
  email: "e2e.dosen@pamongscope.test",
  password: "E2eDosenPass2026",
  name: "Dosen Uji E2E",
  role: "user" as const,
  userType: "dosen",
};
