/**
 * ChaekMate — chaekmate.ts
 * beyond.imweb.me 스타일 스크롤 애니메이션 + 인터랙션
 */

// ==================== TYPES ====================

import { API_BASE_URL as BETA_ACCESS_API_BASE_URL } from './runtime-config.js';

interface RollingStatConfig {
    el: HTMLElement;
    suffix: string;
    min: number;
    max: number;
    timerDelay: number;
}

// ==================== CURSOR ====================

/**
 * 커스텀 커서: 마우스 좌표 추적
 * cursor는 즉시 이동, follower는 부드럽게 지연 추적
 */
const initCursor = (): void => {
    const cursor = document.getElementById('cursor');
    const follower = document.getElementById('cursorFollower');

    if (!cursor || !follower) return;

    let mouseX = 0;
    let mouseY = 0;
    let followerX = 0;
    let followerY = 0;

    document.addEventListener('mousemove', (e: MouseEvent) => {
        mouseX = e.clientX;
        mouseY = e.clientY;

        cursor.style.left = `${mouseX}px`;
        cursor.style.top = `${mouseY}px`;
    });

    // follower: requestAnimationFrame으로 지연 추적
    const animateFollower = (): void => {
        followerX += (mouseX - followerX) * 0.1;
        followerY += (mouseY - followerY) * 0.1;

        follower.style.left = `${followerX}px`;
        follower.style.top = `${followerY}px`;

        requestAnimationFrame(animateFollower);
    };

    animateFollower();

    console.log('✅ 커스텀 커서 초기화 완료');
};

// ==================== HEADER SCROLL ====================

/**
 * 스크롤 시 헤더에 'scrolled' 클래스 추가 → 배경 blur 효과
 */
const initHeaderScroll = (): void => {
    const header = document.getElementById('header');
    if (!header) return;

    window.addEventListener('scroll', () => {
        header.classList.toggle('scrolled', window.scrollY > 40);
    }, { passive: true });

    console.log('✅ 헤더 스크롤 효과 초기화 완료');
};

// ==================== HERO REVEAL ====================

/**
 * 페이지 로드 시 Hero 요소들 순차적으로 등장
 * data-delay 속성 값(ms)만큼 딜레이 적용
 */
const initHeroReveal = (): void => {
    const heroElements = document.querySelectorAll<HTMLElement>('[data-hero-reveal]');

    heroElements.forEach((el) => {
        const delay = parseInt(el.dataset.delay ?? '0', 10);

        setTimeout(() => {
            el.classList.add('is-visible');
        }, delay + 300); // 기본 300ms 후 시작
    });

    console.log('✅ Hero 애니메이션 초기화 완료');
};

// ==================== SCROLL REVEAL ====================

/**
 * IntersectionObserver 기반 스크롤 reveal 시스템
 * [data-scroll-reveal], [data-word-reveal] 요소 대상
 * data-delay 속성으로 순차 딜레이 제어
 */
const initScrollReveal = (): void => {
    const revealTargets = document.querySelectorAll<HTMLElement>(
        '[data-scroll-reveal], [data-word-reveal]'
    );
    const revealTimers = new WeakMap<HTMLElement, number>();

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                const el = entry.target as HTMLElement;
                const delay = parseInt(el.dataset.delay ?? '0', 10);
                const runningTimer = revealTimers.get(el);
                if (runningTimer) {
                    window.clearTimeout(runningTimer);
                    revealTimers.delete(el);
                }

                if (entry.isIntersecting) {
                    const timer = window.setTimeout(() => {
                        el.classList.add('is-visible');
                        revealTimers.delete(el);
                    }, delay);
                    revealTimers.set(el, timer);
                } else {
                    el.classList.remove('is-visible');
                }
            });
        },
        {
            threshold: 0.15,
            rootMargin: '0px 0px -60px 0px',
        }
    );

    revealTargets.forEach((el) => observer.observe(el));

    console.log(`✅ 스크롤 Reveal 초기화 완료 (${revealTargets.length}개 요소)`);
};

// ==================== SLOT COUNTER ====================

const formatStatValue = (value: number, suffix: string): string => {
    return `${value}${suffix}`;
};

const initCounters = (): void => {
    const statNumbers = document.querySelectorAll<HTMLElement>('.stat-number');
    const statsSection = document.querySelector<HTMLElement>('.stats');

    if (!statsSection || statNumbers.length === 0) return;

    const configs: RollingStatConfig[] = Array.from(statNumbers).map((el, index) => ({
        el,
        suffix: el.dataset.suffix ?? '',
        min: parseInt(el.dataset.min ?? '1', 10),
        max: parseInt(el.dataset.max ?? '99', 10),
        timerDelay: 90 + index * 25,
    }));

    let started = false;

    const startRolling = (): void => {
        if (started) return;
        started = true;

        configs.forEach((config) => {
            let current = config.min;
            config.el.textContent = formatStatValue(current, config.suffix);

            window.setInterval(() => {
                const randomStep = Math.floor(Math.random() * 9) + 1;
                current += randomStep;
                if (current > config.max) {
                    current = config.min + (current - config.max - 1);
                }
                config.el.textContent = formatStatValue(current, config.suffix);
            }, config.timerDelay);
        });
    };

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                startRolling();
                observer.disconnect();
            });
        },
        { threshold: 0.4 }
    );

    observer.observe(statsSection);

    console.log('✅ 카운터 애니메이션 초기화 완료');
};

// ==================== SMOOTH SCROLL ====================

/**
 * 앵커 링크 클릭 시 네이티브 smooth scroll
 */
const initSmoothScroll = (): void => {
    document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((link) => {
        link.addEventListener('click', (e: Event) => {
            if ((e.currentTarget as HTMLElement).classList.contains('js-beta-open')) {
                return;
            }
            const href = (e.currentTarget as HTMLAnchorElement).getAttribute('href');
            if (!href || href === '#') {
                e.preventDefault();
                showToast('베타 테스트는 곧 시작됩니다! 🎉');
                return;
            }

            const target = document.querySelector(href);
            if (target) {
                e.preventDefault();
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    });

    console.log('✅ 스무스 스크롤 초기화 완료');
};

// ==================== BETA ACCESS GATE ====================

const BETA_WELCOME_STORAGE_KEY = 'chaekmate_beta_welcome_pending';
const BETA_PENDING_CODE_STORAGE_KEY = 'chaekmate_pending_beta_code';

const createFireworksBurst = (container: HTMLElement): void => {
    const colors = ['#f94144', '#f3722c', '#f9c74f', '#43aa8b', '#4d96ff', '#c77dff', '#ffffff'];
    const isRight = container.id.toLowerCase().includes('right');
    const containerWidth = Math.max(container.clientWidth, 200);
    const containerHeight = Math.max(container.clientHeight, 360);

    const randomInt = (min: number, max: number): number =>
        Math.floor(Math.random() * (max - min + 1)) + min;
    const clamp = (value: number, min: number, max: number): number =>
        Math.max(min, Math.min(max, value));

    for (let i = 0; i < 58; i += 1) {
        const particle = document.createElement('span');
        particle.className = 'beta-firework-particle';
        const startX = isRight
            ? randomInt(containerWidth - 56, containerWidth - 12)
            : randomInt(12, 56);
        const burstBaseYRaw = parseInt(container.dataset.burstY ?? '', 10);
        const burstBaseY = Number.isFinite(burstBaseYRaw)
            ? burstBaseYRaw
            : randomInt(Math.floor(containerHeight * 0.52), Math.floor(containerHeight * 0.86));
        const startY = clamp(randomInt(burstBaseY - 26, burstBaseY + 26), 24, containerHeight - 24);
        const dx = isRight ? `${randomInt(-460, -120)}px` : `${randomInt(120, 460)}px`;
        const dy = `${randomInt(-280, 220)}px`;
        const width = `${randomInt(4, 10)}px`;
        const height = `${randomInt(8, 18)}px`;
        const delay = Math.random() * 0.22;
        const rotateStart = `${randomInt(0, 180)}deg`;
        const rotateEnd = `${randomInt(220, 820)}deg`;
        const color = colors[Math.floor(Math.random() * colors.length)];

        particle.style.setProperty('--sx', `${startX}px`);
        particle.style.setProperty('--sy', `${startY}px`);
        particle.style.setProperty('--dx', dx);
        particle.style.setProperty('--dy', dy);
        particle.style.setProperty('--w', width);
        particle.style.setProperty('--h', height);
        particle.style.setProperty('--r0', rotateStart);
        particle.style.setProperty('--r1', rotateEnd);
        particle.style.animationDelay = `${delay}s`;
        particle.style.animationDuration = `${1.1 + Math.random() * 0.55}s`;
        particle.style.backgroundColor = color;
        particle.style.color = color;

        container.appendChild(particle);
        window.setTimeout(() => particle.remove(), 1800);
    }
};

const initBetaAccessGate = (): void => {
    const openTrigger = document.querySelector<HTMLElement>('.js-beta-open');
    const loginLink = document.getElementById('chaekmateLoginLink') as HTMLAnchorElement | null;
    const returningLoginLink = document.getElementById('betaReturningLoginLink') as HTMLAnchorElement | null;
    const modal = document.getElementById('betaModal');
    const closeTriggers = document.querySelectorAll<HTMLElement>('[data-beta-close]');
    const form = document.getElementById('betaCodeForm') as HTMLFormElement | null;
    const input = document.getElementById('betaCodeInput') as HTMLInputElement | null;
    const message = document.getElementById('betaCodeMessage');
    const successOverlay = document.getElementById('betaSuccessOverlay');
    const successText = successOverlay?.querySelector('.beta-success-text') as HTMLElement | null;
    const leftFireworks = document.getElementById('betaFireworksLeft');
    const rightFireworks = document.getElementById('betaFireworksRight');

    if (!openTrigger || !modal || !form || !input || !message || !successOverlay || !leftFireworks || !rightFireworks) return;

    let betaEntryMode: 'code' | 'home' = 'code';

    const resolveCurrentPath = (): string => `${window.location.pathname}${window.location.search}`;
    const urlParams = new URLSearchParams(window.location.search);
    const getAuthToken = (): string | null => localStorage.getItem('access_token') || localStorage.getItem('token');
    const buildDefaultLoginUrl = (): string => '/login.html?redirect=%2Fchaekmate.html%3Fbeta_required%3D1';
    const buildClaimLoginUrl = (): string => '/login.html?redirect=%2Fchaekmate.html';
    const goToHome = (): void => {
        window.location.href = '/home.html';
    };
    const setPendingCode = (code: string): void => {
        sessionStorage.setItem(BETA_PENDING_CODE_STORAGE_KEY, code);
    };
    const consumePendingCode = (): string | null => {
        const value = sessionStorage.getItem(BETA_PENDING_CODE_STORAGE_KEY);
        if (!value) return null;
        sessionStorage.removeItem(BETA_PENDING_CODE_STORAGE_KEY);
        return value;
    };
    const updateLoginLinks = (): void => {
        const href = buildDefaultLoginUrl();
        if (loginLink) loginLink.href = href;
        if (returningLoginLink) returningLoginLink.href = href;
    };

    const openModal = (): void => {
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        message.textContent = '';
        message.classList.remove('is-success');
        input.value = '';
        window.setTimeout(() => input.focus(), 40);
    };

    const closeModal = (): void => {
        modal.classList.remove('is-open');
        modal.setAttribute('aria-hidden', 'true');
    };

    const showSuccessAndEnter = (successMessage?: string): void => {
        if (successMessage) {
            message.textContent = successMessage;
            message.classList.add('is-success');
        }

        closeModal();
        successOverlay.classList.add('is-visible');
        successOverlay.setAttribute('aria-hidden', 'false');
        requestAnimationFrame(() => alignFireworksToMessage());

        let burstCount = 0;
        const burstTimer = window.setInterval(() => {
            createFireworksBurst(leftFireworks);
            createFireworksBurst(rightFireworks);
            burstCount += 1;
            if (burstCount >= 4) {
                window.clearInterval(burstTimer);
            }
        }, 280);

        window.setTimeout(() => {
            try {
                sessionStorage.setItem(BETA_WELCOME_STORAGE_KEY, JSON.stringify({
                    source: 'beta-access',
                    createdAt: Date.now(),
                }));
            } catch (error) {
                console.warn('베타 환영 상태 저장 실패:', error);
            }
            goToHome();
        }, 2200);
    };

    const claimBetaCode = async (code: string): Promise<{ message?: string }> => {
        const token = getAuthToken();
        if (!token) throw new Error('로그인이 필요합니다.');

        const response = await fetch(`${BETA_ACCESS_API_BASE_URL}/beta-access/claim`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ code }),
        });
        const payload = await response.json().catch(() => null) as { message?: string; detail?: string } | null;
        if (!response.ok) {
            throw new Error(payload?.detail || '베타 권한 등록에 실패했습니다.');
        }
        return payload || {};
    };

    const loadBetaAccessStatus = async (): Promise<void> => {
        updateLoginLinks();

        const token = getAuthToken();
        const betaRequiredFromLoginError = urlParams.get('login_error') === 'beta_access_required';
        if (!token) {
            if (betaRequiredFromLoginError) {
                message.textContent = '베타 코드 미입력 계정은 로그인이 불가합니다.';
                message.classList.remove('is-success');
                openModal();
            }
            return;
        }

        const pendingCode = consumePendingCode();
        if (pendingCode) {
            try {
                const payload = await claimBetaCode(pendingCode);
                showSuccessAndEnter(payload.message || '베타 권한이 등록되었습니다.');
                return;
            } catch (error) {
                message.textContent = error instanceof Error ? error.message : '베타 권한 등록에 실패했습니다.';
                message.classList.remove('is-success');
            }
        }

        try {
            const response = await fetch(`${BETA_ACCESS_API_BASE_URL}/beta-access/status`, {
                cache: 'no-store',
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });
            const payload = await response.json().catch(() => null) as { has_beta_access?: boolean } | null;
            if (!response.ok || !payload?.has_beta_access) {
                if (token && (urlParams.get('beta_required') === '1' || betaRequiredFromLoginError)) {
                    message.textContent = betaRequiredFromLoginError
                        ? '베타 코드 미입력 계정은 로그인이 불가합니다.'
                        : '베타 코드를 입력한 사용자만 서비스에 접근할 수 있습니다.';
                    message.classList.remove('is-success');
                    openModal();
                }
                if (token && loginLink) {
                    loginLink.textContent = '베타 코드 입력';
                    loginLink.href = '#';
                    loginLink.addEventListener('click', (event: Event) => {
                        event.preventDefault();
                        openModal();
                    }, { once: true });
                }
                return;
            }

            betaEntryMode = 'home';
            openTrigger.textContent = '홈으로 이동하기';

            if (loginLink) {
                loginLink.textContent = '홈으로 이동';
                loginLink.href = '/home.html';
            }
            if (returningLoginLink) {
                returningLoginLink.textContent = '이미 로그인된 베타 사용자라면 바로 홈으로 이동하세요';
                returningLoginLink.href = '/home.html';
            }
        } catch (error) {
            console.warn('베타 접근 상태 확인 실패:', error);
        }
    };

    const alignFireworksToMessage = (): void => {
        if (!successText || !leftFireworks || !rightFireworks) return;

        const textRect = successText.getBoundingClientRect();
        const textCenterY = textRect.top + textRect.height / 2;

        [leftFireworks, rightFireworks].forEach((container) => {
            const containerRect = container.getBoundingClientRect();
            const localY = Math.round(textCenterY - containerRect.top);
            container.dataset.burstY = String(localY);
        });
    };

    openTrigger.addEventListener('click', (e: Event) => {
        e.preventDefault();
        if (betaEntryMode === 'home') {
            goToHome();
            return;
        }
        openModal();
    });

    closeTriggers.forEach((el) => {
        el.addEventListener('click', closeModal);
    });

    form.addEventListener('submit', async (e: Event) => {
        e.preventDefault();

        const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]');
        const code = input.value.trim().toUpperCase();
        if (!code) {
            message.textContent = '베타 코드를 입력해주세요.';
            message.classList.remove('is-success');
            input.focus();
            return;
        }

        submitButton?.setAttribute('disabled', 'disabled');
        message.textContent = '베타 코드 확인 중...';
        message.classList.remove('is-success');

        try {
            const response = await fetch(`${BETA_ACCESS_API_BASE_URL}/beta-access/verify`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ code }),
            });
            const payload = await response.json().catch(() => null) as { message?: string; detail?: string } | null;
            if (!response.ok) {
                throw new Error(payload?.detail || '베타 코드를 확인하지 못했습니다.');
            }

            const token = getAuthToken();
            if (!token) {
                setPendingCode(code);
                message.textContent = '코드가 확인되었습니다. 로그인 후 현재 계정에 베타 권한이 등록됩니다.';
                message.classList.add('is-success');
                window.setTimeout(() => {
                    window.location.replace(buildClaimLoginUrl());
                }, 700);
                return;
            }

            const claimPayload = await claimBetaCode(code);
            showSuccessAndEnter(claimPayload.message || payload?.message || '베타 코드가 확인되었습니다.');
        } catch (error) {
            message.textContent = error instanceof Error ? error.message : '베타 코드를 확인하지 못했습니다.';
            message.classList.remove('is-success');
            input.focus();
            input.select();
        } finally {
            submitButton?.removeAttribute('disabled');
        }
    });

    void loadBetaAccessStatus();
};

// ==================== TOAST NOTIFICATION ====================

/**
 * 화면 하단 토스트 알림
 */
const showToast = (message: string): void => {
    // 기존 toast 제거
    document.querySelector('.toast')?.remove();

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;

    Object.assign(toast.style, {
        position: 'fixed',
        bottom: '40px',
        left: '50%',
        transform: 'translateX(-50%) translateY(20px)',
        background: '#0a0a0a',
        color: '#f5f0e8',
        padding: '14px 28px',
        fontSize: '14px',
        fontFamily: "'IBM Plex Sans KR', sans-serif",
        letterSpacing: '0.5px',
        zIndex: '99999',
        opacity: '0',
        transition: 'opacity 0.3s ease, transform 0.3s ease',
        borderLeft: '3px solid #c8a96e',
        pointerEvents: 'none',
    });

    document.body.appendChild(toast);

    // 등장
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            toast.style.opacity = '1';
            toast.style.transform = 'translateX(-50%) translateY(0)';
        });
    });

    // 3초 후 사라짐
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(-50%) translateY(10px)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
};

// ==================== PARALLAX (BG TEXT) ====================

/**
 * Hero 배경 텍스트 패럴랙스
 * 스크롤에 따라 느리게 이동
 */
const initParallax = (): void => {
    const bgTexts = document.querySelectorAll<HTMLElement>('.hero-bg-text');
    if (bgTexts.length === 0) return;

    window.addEventListener('scroll', () => {
        const scrollY = window.scrollY;
        bgTexts.forEach((el) => {
            const speed = parseFloat(el.dataset.speed ?? '0.2');
            el.style.transform = `translateY(${Math.round(scrollY * speed)}px)`;
        });
    }, { passive: true });

    console.log('✅ 패럴랙스 초기화 완료');
};

// ==================== FEATURE CARD TILT ====================

/**
 * Feature 카드에 마우스 기울기(tilt) 효과
 */
const initCardTilt = (): void => {
    const cards = document.querySelectorAll<HTMLElement>('.feature-card, .pricing-card');

    cards.forEach((card) => {
        card.addEventListener('mousemove', (e: MouseEvent) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const centerX = rect.width / 2;
            const centerY = rect.height / 2;

            const rotateX = ((y - centerY) / centerY) * -5;
            const rotateY = ((x - centerX) / centerX) * 5;

            card.style.transform = `perspective(800px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
        });

        card.addEventListener('mouseleave', () => {
            card.style.transform = '';
            card.style.transition = 'transform 0.5s cubic-bezier(0.16, 1, 0.3, 1)';
        });

        card.addEventListener('mouseenter', () => {
            card.style.transition = 'transform 0.1s ease';
        });
    });

    console.log('✅ 카드 틸트 효과 초기화 완료');
};

// ==================== INIT ====================

const init = (): void => {
    console.log('🚀 ChaekMate 초기화 시작...');

    initHeaderScroll();
    initHeroReveal();
    initScrollReveal();
    initCounters();
    initSmoothScroll();
    initBetaAccessGate();
    initParallax();
    initCardTilt();

    console.log('✨ ChaekMate 모든 초기화 완료!');
};

document.addEventListener('DOMContentLoaded', init);
