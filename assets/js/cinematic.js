
    const scrollMedia = document.getElementById("scroll-media");
    const scrollVideo = document.getElementById("scroll-video");
    const introSection = document.getElementById("intro");
    const scrollStory = document.querySelector(".scroll-story");
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const saveData = Boolean(navigator.connection && navigator.connection.saveData);
    const panels = [
      document.getElementById("panel-1"),
      document.getElementById("panel-2"),
      document.getElementById("panel-3"),
      document.getElementById("panel-4")
    ];

    // The original cinematic asset is 30 fps. Keep at most one seek in flight
    // and always replace a queued target with the latest scroll position.
    const frameInterval = 1 / 30;
    const seekInterval = 1000 / 30;
    let sceneFrame = 0;
    let seekTimer = 0;
    let lastSeekAt = -Infinity;
    let activePanel = 0;
    let sceneVisible = true;
    let videoFailed = false;
    let staticHero = false;
    let introLength = 0;
    let scrubLength = 0;
    let targetTime = 0;

    function setActivePanel(activeIndex) {
      if (activeIndex === activePanel) return;
      panels.forEach((panel, index) => {
        const isActive = index === activeIndex;
        if (index !== activePanel && !isActive) return;
        panel.classList.toggle("active", isActive);
        panel.setAttribute("aria-hidden", String(!isActive));
        panel.inert = !isActive;
      });
      activePanel = activeIndex;
    }

    function updatePanels(progress) {
      if (progress < 0.12) setActivePanel(0);
      else if (progress < 0.35) setActivePanel(1);
      else if (progress < 0.61) setActivePanel(2);
      else if (progress < 0.84) setActivePanel(3);
      else setActivePanel(-1);
    }

    function measureScene() {
      introLength = introSection.offsetHeight;
      const screens = parseFloat(getComputedStyle(introSection)
        .getPropertyValue("--hero-screen-count")) || 3.3;
      // The spacer uses small viewport units to avoid jumps as mobile
      // browser controls expand and collapse.
      scrubLength = Math.max(1, introLength * (1 - 1 / screens));
      scheduleScene();
    }

    function scheduleScene() {
      if (!sceneFrame) sceneFrame = requestAnimationFrame(renderScrollScene);
    }

    function clearSeekTimer() {
      if (seekTimer) clearTimeout(seekTimer);
      seekTimer = 0;
    }

    function requestLatestFrame() {
      if (!sceneVisible || document.hidden || staticHero || videoFailed ||
          scrollVideo.readyState < 1 || scrollVideo.seeking ||
          !Number.isFinite(scrollVideo.duration)) return;

      const difference = Math.abs(scrollVideo.currentTime - targetTime);
      if (difference < frameInterval / 2) {
        if (scrollVideo.readyState >= 2) scrollMedia.classList.add("video-ready");
        return;
      }

      const elapsed = performance.now() - lastSeekAt;
      if (elapsed < seekInterval) {
        if (!seekTimer) {
          seekTimer = setTimeout(() => {
            seekTimer = 0;
            scheduleScene();
          }, Math.ceil(seekInterval - elapsed));
        }
        return;
      }

      clearSeekTimer();
      lastSeekAt = performance.now();
      try {
        scrollVideo.currentTime = targetTime;
      } catch {
        // Some mobile browsers cannot seek until more data has arrived.
        // Media readiness events will retry the current target.
      }
    }

    function renderScrollScene() {
      sceneFrame = 0;
      const y = Math.max(0, window.scrollY);
      const visible = y < introLength;

      if (visible !== sceneVisible) {
        sceneVisible = visible;
        scrollMedia.classList.toggle("scene-offscreen", !visible);
        scrollStory.classList.toggle("scene-offscreen", !visible);
      }

      if (!visible || document.hidden) {
        clearSeekTimer();
        setActivePanel(-1);
        return;
      }

      if (staticHero) {
        setActivePanel(0);
        return;
      }

      const progress = Math.min(1, y / scrubLength);
      updatePanels(progress);

      if (Number.isFinite(scrollVideo.duration)) {
        const lastFrame = Math.max(0, scrollVideo.duration - frameInterval);
        targetTime = Math.min(lastFrame,
          Math.round(progress * lastFrame / frameInterval) * frameInterval);
        requestLatestFrame();
      }
    }

    function enableScrollVideo() {
      staticHero = motionPreference.matches || saveData;
      document.documentElement.classList.toggle("hero-static", staticHero);
      if (staticHero) {
        clearSeekTimer();
        scrollMedia.classList.remove("video-ready");
        if (scrollVideo.hasAttribute("src")) {
          scrollVideo.removeAttribute("src");
          scrollVideo.load();
        }
      } else if (!scrollVideo.hasAttribute("src") && !videoFailed) {
        scrollVideo.src = scrollVideo.dataset.src;
        scrollVideo.load();
      }
      measureScene();
    }

    // A completed seek or newly available frame catches up even after
    // scrolling stops; the poster remains visible until a usable frame exists.
    ["loadedmetadata", "loadeddata", "canplay", "seeked"].forEach(event => {
      scrollVideo.addEventListener(event, scheduleScene);
    });

    scrollVideo.addEventListener("error", () => {
      if (staticHero) return;
      videoFailed = true;
      clearSeekTimer();
      scrollMedia.classList.remove("video-ready");
      // Keep the original scroll length and all four text panels on the
      // poster if video delivery fails, rather than jumping the page.
      scheduleScene();
    });

    window.addEventListener("scroll", scheduleScene, { passive: true });
    window.addEventListener("resize", measureScene, { passive: true });
    window.addEventListener("pageshow", measureScene);
    document.addEventListener("visibilitychange", scheduleScene);
    if (motionPreference.addEventListener) {
      motionPreference.addEventListener("change", enableScrollVideo);
    } else if (motionPreference.addListener) {
      motionPreference.addListener(enableScrollVideo);
    }
    enableScrollVideo();
  