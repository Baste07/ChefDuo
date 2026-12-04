(() => {
  try {
    if (sessionStorage.getItem("chefduo-admin-dashboard-loading") !== "1") return;

    const screen = document.createElement("div");
    screen.className = "dashboard-loading";
    screen.setAttribute("role", "status");
    screen.setAttribute("aria-live", "polite");

    const announcement = document.createElement("span");
    announcement.className = "dashboard-loading__announcement";
    announcement.textContent = "Preparing your ChefDuo dashboard";

    const scene = document.createElement("span");
    scene.className = "dashboard-loading__scene";
    scene.setAttribute("aria-hidden", "true");

    const chili = document.createElement("img");
    chili.className = "dashboard-loading__chili";
    chili.src = "/assets/login-ingredients/chili.webp";
    chili.alt = "";
    chili.width = 48;
    chili.height = 48;
    chili.draggable = false;
    scene.append(chili);

    for (let index = 0; index < 3; index += 1) {
      const dot = document.createElement("span");
      dot.className = `dashboard-loading__dot dashboard-loading__dot--${index + 1}`;
      scene.append(dot);
    }

    screen.append(scene, announcement);
    document.body.append(screen);
  } catch {
    // If storage is unavailable, the app can still show the loader after authorization.
  }
})();
