export function shouldShowStaffDesignPreview(
  hostname: string,
  search: string,
  development: boolean,
) {
  const params = new URLSearchParams(search);
  const isAlpenPreviewDeployment =
    hostname.startsWith("alpensmp-preview-git-") && hostname.endsWith("-sbdfsbfuhs.vercel.app");

  if (isAlpenPreviewDeployment) return params.get("login") !== "1";
  return development && params.get("designPreview") === "1";
}

export function shouldShowStaffLiveDataPreview(hostname: string, search: string) {
  const params = new URLSearchParams(search);
  return (
    hostname === "alpensmp.net" &&
    params.get("designPreview") === "live" &&
    params.get("login") !== "1"
  );
}
