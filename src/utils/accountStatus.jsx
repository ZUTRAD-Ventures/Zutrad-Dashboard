// Signs the person out the moment the server says their account was deactivated.
// The backend (middleware/auth.js) answers 403 { code: "ACCOUNT_DEACTIVATED" } on
// every request from a deactivated account, so this one hook covers every page
// and every fetch without touching each module. Installed once from index.js.
const DEFAULT_MESSAGE = "This account has been deactivated. Please contact an administrator.";

export const installDeactivationGuard = () => {
  if (typeof window === "undefined" || window.__deactivationGuard) return;
  window.__deactivationGuard = true;
  const original = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const res = await original(...args);
    if (res.status === 403) {
      try {
        const body = await res.clone().json();
        if (body?.code === "ACCOUNT_DEACTIVATED" && localStorage.getItem("token")) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          sessionStorage.setItem("authNotice", body.message || DEFAULT_MESSAGE);
          window.location.assign("/login");
        }
      } catch {
        /* not JSON: leave the response alone */
      }
    }
    return res;
  };
};
