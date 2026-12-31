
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

    // The last molecule flares at frame 225. Letters appear at 232.
    // Let the greeting rise under the mark while the last frames still play.
    let presentedFrame = 0;
    let endStart = 0;
    let logoAt = 0;
    function frameAt(y) {
      if (y <= endStart) return Math.round(220 * y / endStart);
      if (y <= logoAt) return 220 + Math.round(15 * (y - endStart) / (logoAt - endStart));
      return Math.min(292,235 + Math.round(57 * (y - logoAt) / (introLength - logoAt)));
    }

    function updatePanels(frame) {
      const visibleFrame = presentedFrame;
      const late = frame >= 220 || visibleFrame >= 225;
      // Avoid showing a left-hand panel over the opening portrait on large jumps.
      if (frame >= 103 && visibleFrame < 36) { setActivePanel(-1); return; }
      scrollMedia.classList.toggle('logo', frame >= 220);
      if (late) { panels[3].style.removeProperty("opacity"); setActivePanel(-1); return; }
      if (frame < 36) setActivePanel(0);
      else if (frame < 103) setActivePanel(1);
      else if (frame < 178) setActivePanel(2);
      else {
        panels[3].style.opacity = String(Math.min(1,(220-frame)/9,(frame-177)/6));
        setActivePanel(3);
      }
      if (activePanel !== 3) panels[3].style.removeProperty('opacity');
    }

    function measureScene() {
      introLength = introSection.offsetHeight;
      const screens = parseFloat(getComputedStyle(introSection).getPropertyValue('--hero-screen-count')) || 2.8;
      const unit = introLength / screens;
      const stacked = matchMedia('(max-width:900px) and (min-height:561px), (max-width:560px) and (orientation:portrait)').matches;
      endStart = Math.max(1,introLength - unit);
      logoAt = introLength - unit * (stacked ? .59 : .79);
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
        presentedFrame = 0;
        scrollMedia.classList.remove("logo");
        setActivePanel(0);
        return;
      }

      const frame = frameAt(y);
      updatePanels(frame);

      if (Number.isFinite(scrollVideo.duration)) {
        const lastFrame = Math.max(0, scrollVideo.duration - frameInterval);
        targetTime = Math.min(lastFrame,
          frame * frameInterval);
        requestLatestFrame();
      }
    }

    function enableScrollVideo() {
      staticHero = motionPreference.matches || saveData || videoFailed;
      document.documentElement.classList.toggle("hero-static", staticHero);
      if (staticHero) {
        clearSeekTimer();
        scrollMedia.classList.remove("video-ready");
        if (scrollVideo.hasAttribute("src")) {
          scrollVideo.removeAttribute("src");
          scrollVideo.load();
        }
      } else if (!scrollVideo.hasAttribute("src") && !videoFailed) {
        const network = navigator.connection;
        const pixels = Math.max(window.innerWidth,window.innerHeight) * (devicePixelRatio || 1);
        const compact = pixels <= 1280 || (network && ['2g','slow-2g','3g'].includes(network.effectiveType));
        scrollVideo.src = compact ? scrollVideo.dataset.compact : scrollVideo.dataset.src;
        scrollVideo.load();
      }
      measureScene();
    }

    // A completed seek or newly available frame catches up even after
    // scrolling stops; the poster remains visible until a usable frame exists.
    ["loadedmetadata", "loadeddata", "canplay", "seeked"].forEach(event => {
      scrollVideo.addEventListener(event, () => {
        if (!scrollVideo.seeking && scrollVideo.readyState >= 2) {
          presentedFrame = Math.round(scrollVideo.currentTime * 30);
          scrollMedia.classList.add("video-ready");
        }
        scheduleScene();
      });
    });

    scrollVideo.addEventListener("error", () => {
      if (staticHero) return;
      if (scrollVideo.getAttribute('src') === scrollVideo.dataset.compact) {
        scrollVideo.src = scrollVideo.dataset.src;
        scrollVideo.load();
        return;
      }
      videoFailed = true;
      clearSeekTimer();
      scrollMedia.classList.remove("video-ready");
      enableScrollVideo();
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
  