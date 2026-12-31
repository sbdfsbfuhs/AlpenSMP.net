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
