// Handle home video click to navigate to work page
document.addEventListener('DOMContentLoaded', function() {
    const homeVideo = document.getElementById('homeVideo');

    if (homeVideo) {
        homeVideo.addEventListener('click', function() {
            window.location.href = '/work';
        });
        homeVideo.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                window.location.href = '/work';
            }
        });

        // The splash only works if the reel autoplays. Browsers that block it
        // (Low Power Mode on Mac/iPhone, Safari "Never Auto-Play", data saver)
        // would otherwise show a frozen frame with a play button, so in that
        // case skip straight to the grid. The video stays invisible (body shows
        // the poster) until it's actually playing.
        const video = homeVideo.querySelector('video');
        if (video) {
            let entered = false;
            const skipToGrid = () => {
                if (entered || !video.paused) return;
                // Opened in a background tab: browsers hold playback until the
                // tab is looked at, which isn't the same as blocking it.
                if (document.hidden) {
                    document.addEventListener('visibilitychange', () => {
                        video.play().catch(() => {});
                        setTimeout(skipToGrid, 1200);
                    }, { once: true });
                    return;
                }
                entered = true;
                window.location.replace('/work');
            };

            video.addEventListener('playing', () => {
                homeVideo.classList.add('is-playing');
            });

            const p = video.play();
            if (p && p.catch) {
                p.catch((err) => {
                    // AbortError just means a load interrupted this call; only
                    // NotAllowedError means autoplay is actually blocked.
                    if (err && err.name === 'NotAllowedError') skipToGrid();
                });
            }

            // Some browsers block without rejecting. Once there's enough data
            // to play, give it a moment; if it still hasn't started, bail.
            const checkSoon = () => setTimeout(skipToGrid, 1200);
            if (video.readyState >= 3) checkSoon();
            else video.addEventListener('canplay', checkSoon, { once: true });
        }
    }

    // Set dynamic header link based on current page
    const headerLogo = document.querySelector('.header-logo');

    if (headerLogo) {
        const currentPage = window.location.pathname;

        // If on work page, link to homepage; otherwise link to work page
        if (currentPage.includes('work')) {
            headerLogo.href = '/';
        } else {
            headerLogo.href = '/work';
        }
    }

    // Lazy-load video thumbnails on the work page: starts paused with poster
    // visible, only loads the .mp4 when scrolled into view. Cuts initial
    // load from ~25MB of parallel video requests down to ~1MB of posters.
    const lazyVideos = document.querySelectorAll('video[data-src]');
    if (lazyVideos.length) {
        const loadVideo = (v) => {
            if (v.dataset.loaded === '1') return;
            v.dataset.loaded = '1';
            const src = v.dataset.src;
            // Inject a <source> child so existing markup pattern still works.
            const source = document.createElement('source');
            source.src = src;
            source.type = 'video/mp4';
            v.appendChild(source);
            v.load();
            v.play().catch(() => {});
        };
        if ('IntersectionObserver' in window) {
            const io = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        loadVideo(entry.target);
                        io.unobserve(entry.target);
                    }
                });
            }, { rootMargin: '300px 0px' });
            lazyVideos.forEach((v) => io.observe(v));
        } else {
            // Old browsers — just load them all.
            lazyVideos.forEach(loadVideo);
        }
    }

    // Grid titles sit over the thumbnail, so pick black or white type per tile
    // by measuring the brightness of the poster region right behind the title.
    document.querySelectorAll('.grid-item .grid-poster').forEach((poster) => {
        const item = poster.closest('.grid-item');
        if (!item) return;

        const pickTitleColor = (img) => {
            if (!img.naturalWidth) return;
            try {
                const canvas = document.createElement('canvas');
                canvas.width = 48;
                canvas.height = 12;
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                // Sample exactly the part of the poster behind the title text:
                // map the title's on-screen box back into image pixels,
                // accounting for object-fit: cover cropping.
                const title = item.querySelector('.project-title');
                const media = poster.getBoundingClientRect();
                const box = title.getBoundingClientRect();
                const pad = 6;
                const scale = Math.max(media.width / img.naturalWidth, media.height / img.naturalHeight);
                const offX = (media.width - img.naturalWidth * scale) / 2;
                const offY = (media.height - img.naturalHeight * scale) / 2;
                // Right-aligned text: the box spans the full row, so measure the text run itself.
                const range = document.createRange();
                range.selectNodeContents(title);
                const text = range.getBoundingClientRect();
                const left = (text.width ? text.left : box.left) - media.left - pad;
                const top = box.top - media.top - pad;
                const right = (text.width ? text.right : box.right) - media.left + pad;
                const bottom = box.bottom - media.top + pad;
                const sx = Math.max(0, (left - offX) / scale);
                const sy = Math.max(0, (top - offY) / scale);
                const sw = Math.max(1, Math.min(img.naturalWidth - sx, (right - left) / scale));
                const sh = Math.max(1, Math.min(img.naturalHeight - sy, (bottom - top) / scale));
                ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

                const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                let total = 0;
                for (let i = 0; i < data.length; i += 4) {
                    // Rec. 709 luma
                    total += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
                }
                const avg = total / (data.length / 4);
                item.classList.toggle('title-dark', avg > 140);
            } catch (e) {
                // Canvas unavailable or tainted — keep the default white type.
            }
        };

        // With srcset, poster.naturalWidth is scaled for screen density rather
        // than real pixels, so measure against a plain copy of the chosen file.
        const measure = () => {
            const raw = new Image();
            raw.onload = () => pickTitleColor(raw);
            raw.src = poster.currentSrc || poster.src;
        };
        if (poster.complete && poster.naturalWidth) measure();
        else poster.addEventListener('load', measure, { once: true });
    });

    // Work/homepage grid: videos start paused on their poster still and only
    // play on hover, pausing and resetting back to the poster on mouse-leave.
    const canHover = window.matchMedia('(hover: hover)').matches;
    document.querySelectorAll('.grid-item').forEach((item) => {
        const video = item.querySelector('video');
        if (!video || !canHover) return;
        let resetTimer;

        item.addEventListener('mouseenter', () => {
            clearTimeout(resetTimer);
            video.play().catch(() => {});
        });

        video.addEventListener('playing', () => item.classList.add('is-playing'));

        item.addEventListener('mouseleave', () => {
            video.pause();
            item.classList.remove('is-playing');
            resetTimer = setTimeout(() => {
                video.currentTime = 0;
            }, 300);
        });
    });

    // Project page hero video: if autoplay is blocked, keep the poster visible
    // (so the user sees the still rather than nothing).
    document.querySelectorAll('.project-video video').forEach((heroVideo) => {
        if (heroVideo.muted && !heroVideo.hasAttribute('data-autoplay-visible')) {
            heroVideo.play().catch(() => {});
        }
    });

    // Sound toggle for project videos with audio (marked data-sound).
    // Turning one on mutes any other video on the page.
    const soundVideos = document.querySelectorAll('.project-video video[data-sound]');
    const speaker = '<path d="M4 9h3l5-4v14l-5-4H4z" fill="currentColor"/>';
    soundVideos.forEach((v) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sound-toggle';
        btn.innerHTML =
            '<svg class="icon-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">' +
            speaker + '<path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>' +
            '<svg class="icon-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">' +
            speaker + '<path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
        const sync = () => {
            btn.classList.toggle('is-on', !v.muted);
            btn.setAttribute('aria-label', v.muted ? 'Turn sound on' : 'Turn sound off');
        };
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const turnOn = v.muted;
            if (turnOn) {
                soundVideos.forEach((o) => { if (o !== v) o.muted = true; });
                if (v.ended) v.currentTime = 0;
                v.play().catch(() => {});
            }
            v.muted = !turnOn;
        });
        v.addEventListener('volumechange', sync);
        sync();
        v.closest('.project-video').appendChild(btn);
    });

    // Secondary project videos (data-autoplay-visible) don't download until
    // they scroll near the viewport, then play muted like the main one.
    const lazyHeroes = document.querySelectorAll('.project-video video[data-autoplay-visible]');
    if (lazyHeroes.length) {
        const start = (v) => { v.preload = 'auto'; v.play().catch(() => {}); };
        if ('IntersectionObserver' in window) {
            const io = new IntersectionObserver((entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        start(entry.target);
                        io.unobserve(entry.target);
                    }
                });
            }, { rootMargin: '200px 0px' });
            lazyHeroes.forEach((v) => io.observe(v));
        } else {
            lazyHeroes.forEach(start);
        }
    }

    // Project page keyboard nav: left/right arrows jump to prev/next project.
    const navRow = document.querySelector('.project-nav-row');
    if (navRow) {
        const prevLink = navRow.querySelector('a:first-child');
        const nextLink = navRow.querySelector('a:last-child');
        document.addEventListener('keydown', (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            if (lightboxOpen) return;
            // Arrow keys on a focused video scrub it; don't jump projects.
            if (e.target.closest && e.target.closest('video, input, textarea')) return;
            if (e.key === 'ArrowLeft' && prevLink) {
                window.location.href = prevLink.href;
            } else if (e.key === 'ArrowRight' && nextLink) {
                window.location.href = nextLink.href;
            }
        });
    }

    // Stills lightbox: click a still to enlarge, flip through with
    // arrows/keyboard, click outside or Escape to close.
    const stillImages = Array.from(document.querySelectorAll('.project-stills img'));
    let lightboxOpen = false;

    if (stillImages.length) {
        let currentIndex = 0;

        const overlay = document.createElement('div');
        overlay.className = 'lightbox-overlay';
        overlay.innerHTML = `
            <button class="lightbox-close" aria-label="Close">&times;</button>
            <button class="lightbox-arrow lightbox-prev" aria-label="Previous still">&lsaquo;</button>
            <img class="lightbox-img" src="" alt="">
            <button class="lightbox-arrow lightbox-next" aria-label="Next still">&rsaquo;</button>
            <div class="lightbox-counter"></div>
        `;
        document.body.appendChild(overlay);

        const lightboxImg = overlay.querySelector('.lightbox-img');
        const counter = overlay.querySelector('.lightbox-counter');
        const closeBtn = overlay.querySelector('.lightbox-close');
        const prevBtn = overlay.querySelector('.lightbox-prev');
        const nextBtn = overlay.querySelector('.lightbox-next');

        const show = (index) => {
            currentIndex = (index + stillImages.length) % stillImages.length;
            // Full-resolution version when the page provides one (data-full),
            // otherwise the grid-size image.
            const still = stillImages[currentIndex];
            // Show the already-loaded grid image at once, then swap in the full
            // version when it's ready (unless they've moved on by then).
            lightboxImg.src = still.src;
            if (still.dataset.full) {
                const full = new Image();
                full.src = still.dataset.full;
                full.decode().then(() => {
                    if (stillImages[currentIndex] === still) lightboxImg.src = full.src;
                }).catch(() => {});
            }
            lightboxImg.alt = still.alt;
            // Warm the neighbours so arrowing through stays instant.
            [currentIndex - 1, currentIndex + 1].forEach((i) => {
                const n = stillImages[(i + stillImages.length) % stillImages.length];
                if (n.dataset.full) new Image().src = n.dataset.full;
            });
            counter.textContent = `${currentIndex + 1} / ${stillImages.length}`;
        };

        const open = (index) => {
            show(index);
            overlay.classList.add('active');
            document.documentElement.style.overflow = 'hidden';
            lightboxOpen = true;
        };

        const close = () => {
            overlay.classList.remove('active');
            document.documentElement.style.overflow = '';
            lightboxOpen = false;
            stillImages[currentIndex].focus({ preventScroll: true });
        };

        stillImages.forEach((img, index) => {
            img.tabIndex = 0;
            img.setAttribute('role', 'button');
            img.addEventListener('click', () => open(index));
            img.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    open(index);
                }
            });
        });

        // Swipe between stills on touchscreens.
        let touchX = null;
        let touchY = 0;
        overlay.addEventListener('touchstart', (e) => {
            touchX = e.touches.length === 1 ? e.touches[0].clientX : null;
            touchY = e.touches[0].clientY;
        }, { passive: true });
        overlay.addEventListener('touchend', (e) => {
            if (touchX === null) return;
            const dx = e.changedTouches[0].clientX - touchX;
            const dy = e.changedTouches[0].clientY - touchY;
            touchX = null;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) show(currentIndex + (dx < 0 ? 1 : -1));
        }, { passive: true });

        closeBtn.addEventListener('click', close);
        prevBtn.addEventListener('click', () => show(currentIndex - 1));
        nextBtn.addEventListener('click', () => show(currentIndex + 1));

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) close();
        });

        document.addEventListener('keydown', (e) => {
            if (!lightboxOpen) return;
            if (e.key === 'Escape') close();
            else if (e.key === 'ArrowLeft') show(currentIndex - 1);
            else if (e.key === 'ArrowRight') show(currentIndex + 1);
        });
    }
});
