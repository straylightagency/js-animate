import Playable from './Playable.js';

/**
 * Standalone Animation class using browser Web Animations API
 *
 * @author anthony@straylightagency.be
 */
export default class DomAnimation extends Playable {
    /**
     * @type {null|Element}
     */
    element = null;

    /**
     * @type {Array}
     */
    keyframes = [];

    /**
     * @type {null|Animation}
     */
    waapiAnimation = null;

    /**
     * @type {null|Function}
     */
    #resolve = null;

    /**
     * @type {null|Function}
     */
    #reject = null;

    /**
     * @type {null|Promise}
     */
    #promise = null;

    /**
     * @type {null}
     */
    #abortHandler = null;

    /**
     * @param {Object} config
     * @param {Element} config.element
     * @param {Array} config.keyframes
     * @param {Number} config.duration
     * @param {Number} [config.delay=0]
     * @param {String} [config.easing='linear']
     * @param {Boolean} [config.autoplay=true]
     * @param {Number} [config.timeScale=1]
     * @param {'normal'|'reverse'} [config.direction='normal']
     */
    constructor(config) {
        super(config);

        const {
            element,
            keyframes,
            duration,
            delay = 0,
            easing = 'linear',
            autoplay = true,
        } = config;

        this.element = element;
        this.keyframes = keyframes;
        this.duration = duration;
        this.delay = delay;
        this.easing = easing;

        this.initNativeAnimation();

        if (autoplay) {
            this.start();
        }
    }

    /**
     * @return {Playable|Promise}
     */
    start() {
        console.log( this.element )

        if (this.running) {
            this.abort();
        }

        return super.start();
    }

    /**
     * @return {void}
     */
    initNativeAnimation() {
        if (!this.element) return;

        this.waapiAnimation = this.element.animate(this.keyframes, {
            duration: this.duration,
            delay: this.delay,
            easing: this.easing,
            fill: 'both',
        });

        this.waapiAnimation.currentTime = 0;
        this.waapiAnimation.pause();

        this.#syncPlaybackRate();
    }

    /**
     * @param {'normal'|'reverse'} [direction]
     * @returns {DomAnimation}
     */
    reverse(direction) {
        super.reverse(direction);
        this.#syncPlaybackRate();
        return this;
    }

    /**
     * @param {Number} scale
     * @returns {DomAnimation}
     */
    setTimeScale(scale) {
        super.setTimeScale(scale);
        this.#syncPlaybackRate();
        return this;
    }

    /**
     * @returns {Promise|DomAnimation}
     */
    resume() {
        if (this.signal?.aborted) {
            return Promise.reject(new DOMException('Aborted', 'AbortError'));
        }

        if (this.controlledBySequence) {
            return this;
        }

        if (this.running && this.#promise) return this.#promise;

        this.running = true;

        if (!this.hasStarted) {
            this.hasStarted = true;
            if (typeof this.onStart === 'function') {
                this.onStart(this);
            }
        }

        this.#promise = new Promise((resolve, reject) => {
            this.#resolve = resolve;
            this.#reject = reject;

            this.#registerAbortHandler();

            this.#syncPlaybackRate();
            this.waapiAnimation.play();

            this.#trackProgress();

            this.waapiAnimation.finished
                .then(() => {
                    this.running = false;

                    const isReverse = this.direction === 'reverse';
                    this.timing = isReverse ? 0 : this.duration;
                    const endProgress = isReverse ? 0 : 1;

                    if (typeof this.onUpdate === 'function') {
                        this.onUpdate(endProgress, this.timing, this);
                    }

                    if (typeof this.onComplete === 'function') {
                        this.onComplete(this);
                    }

                    if (this.#resolve) {
                        const resolveFn = this.#resolve;
                        this.#clearPromiseHandles();
                        resolveFn(this);
                    }
                })
                .catch(err => {
                    if (err.name !== 'AbortError' && this.#reject) {
                        const rejectFn = this.#reject;
                        this.#clearPromiseHandles();
                        rejectFn(err);
                    }
                });
        });

        return this.#promise;
    }

    /**
     * @returns {DomAnimation}
     */
    pause() {
        if (!this.running) return this;

        this.running = false;

        if (this.waapiAnimation) {
            this.waapiAnimation.pause();
        }

        if (typeof this.onPause === 'function') {
            this.onPause(this);
        }

        return this;
    }

    /**
     * @param {Number} timeMs
     * @returns {DomAnimation}
     */
    to(timeMs) {
        if (!Number.isFinite(timeMs)) {
            throw new TypeError('Animation time must be a finite number.');
        }

        const effectiveTime = timeMs - this.delay;
        const previousTiming = this.timing;

        this.timing = Math.max(
            0,
            Math.min(effectiveTime, this.duration)
        );

        if (this.waapiAnimation) {
            this.waapiAnimation.currentTime = this.timing;
        }

        if (typeof this.onUpdate === 'function' && effectiveTime >= 0) {
            const progress = this.duration > 0
                ? this.timing / this.duration
                : 1;

            this.onUpdate(progress, this.timing, this);
        }

        if (this.controlledBySequence) {
            const isReverse = this.direction === 'reverse';

            const reachedEnd = !isReverse
                && previousTiming < this.duration
                && this.timing >= this.duration;

            const reachedStart = isReverse
                && previousTiming > 0
                && this.timing <= 0;

            if (reachedEnd || reachedStart) {
                if (typeof this.onComplete === 'function') {
                    this.onComplete(this);
                }
            }
        }

        return this;
    }

    /**
     * @param {Number} localTime
     * @return {void}
     */
    evaluate(localTime) {
        this.to(localTime);
    }

    /**
     * @param {Boolean} reject
     * @returns {DomAnimation}
     */
    abort(reject = true) {
        this.pause();

        if (this.waapiAnimation) {
            this.waapiAnimation.cancel();
        }

        if (typeof this.onAbort === 'function') {
            this.onAbort(this);
        }

        if (this.#reject && reject) {
            const rejectFn = this.#reject;

            this.#clearPromiseHandles();

            rejectFn(new DOMException('Aborted', 'AbortError'));
        }

        if ( ! reject ) {
            this.#clearPromiseHandles();
        }

        return this;
    }

    /**
     * @param {Boolean} reject
     * @returns {DomAnimation}
     */
    interrupt(reject = false) {
        if (this.waapiAnimation) {
            const styles = getComputedStyle(this.element);

            const properties = this.keyframes.reduce((result, frame) => {
                Object.keys(frame).forEach(property => {
                    result.add(property);
                });

                return result;
            }, new Set());

            properties.forEach(property => {
                this.element.style[property] = styles[property];
            });
        }

        return this.abort( reject );
    }

    /**
     * @private
     * @return {void}
     */
    #syncPlaybackRate() {
        if (this.waapiAnimation) {
            const dirRate = this.direction === 'reverse' ? -1 : 1;
            this.waapiAnimation.playbackRate = dirRate * this.timeScale;
        }
    }

    /**
     * @private
     * @return {void}
     */
    #trackProgress() {
        if (!this.running || typeof this.onUpdate !== 'function') return;

        if (this.waapiAnimation) {
            this.timing = typeof this.waapiAnimation.currentTime === 'number'
                ? this.waapiAnimation.currentTime
                : this.timing;

            const progress = this.duration > 0 ? this.timing / this.duration : 0;
            this.onUpdate(progress, this.timing, this);
        }

        requestAnimationFrame(() => this.#trackProgress());
    }

    /**
     * @private
     * @return {void}
     */
    #clearPromiseHandles() {
        this.#resolve = null;
        this.#reject = null;
        this.#promise = null;

        this.#removeAbortHandler();
    }

    /**
     * @private
     * @return {void}
     */
    #registerAbortHandler() {
        if (!this.signal) return;

        this.#abortHandler = () => this.abort();

        this.signal.addEventListener(
            'abort',
            this.#abortHandler,
            { once: true }
        );
    }

    /**
     * @private
     * @return {void}
     */
    #removeAbortHandler() {
        if (!this.signal || !this.#abortHandler) return;

        this.signal.removeEventListener(
            'abort',
            this.#abortHandler
        );

        this.#abortHandler = null;
    }
}