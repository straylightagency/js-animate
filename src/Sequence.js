import Playable from "./Playable.js";
import Animation from "./Animation.js";

/**
 * Animation Sequence class
 *
 * @author anthony@straylightagency.be
 */
export default class Sequence extends Playable {
    /**
     * @type {Array<{item: Playable, startTime: number, endTime: Number}>}
     */
    items = [];

    /**
     * @param {Array<Playable|{}>} animations
     * @param {Object} [config={}]
     */
    constructor(animations = [], config = {}) {
        super(config);

        this.items = [];
        this.duration = 0;

        animations.forEach(anim => this.add(anim));
    }

    /**
     * @param {Number} scale
     * @returns {Sequence}
     */
    setTimeScale(scale) {
        super.setTimeScale(scale);

        for (const { item } of this.items) {
            item.setTimeScale(this.timeScale);
        }

        return this;
    }

    /**
     * @param {Playable|{}} animation
     * @param {null|string|Number} position
     * @returns {Sequence}
     */
    add(animation, position = null) {
        let startTime = this.duration;

        if (typeof position === 'number') {
            startTime = position;
        } else if (typeof position === 'string') {
            const prevItem = this.items[this.items.length - 1];
            const lastStartTime = prevItem ? prevItem.startTime : 0;
            const lastEndTime = prevItem ? prevItem.endTime : 0;

            if (position === '<') {
                startTime = lastStartTime;
            } else if (position === '>') {
                startTime = lastEndTime;
            } else if (position.startsWith('+=') || position.startsWith('-=')) {
                const offset = parseFloat(position.replace('=', ''));
                startTime = this.duration + offset;
            }
        }

        let item;

        if (animation instanceof Playable) {
            item = animation;
            item.pause();
        } else {
            item = new Animation({ ...animation, autoplay: false });
        }

        item.controlledBySequence = true;

        item.setTimeScale(this.timeScale);
        item.reverse(this.direction);

        const start = startTime !== null ? startTime : this.duration;
        const end = start + item.duration;

        this.items.push({ item, startTime: start, endTime: end });

        this.recalculateDuration();

        return this;
    }

    /**
     * @param {Playable|{}} animation
     * @param {Number} timeMs
     * @returns {Sequence}
     */
    addAt(animation, timeMs) {
        return this.add(animation, timeMs);
    }

    /**
     * @returns {any}
     */
    start() {
        this.recalculateDuration();

        for (const { item } of this.items) {
            item.hasStarted = false;
            item.hasCompleted = false;
        }

        const startTime = this.direction === 'reverse'
            ? this.duration
            : 0;

        this.to(startTime);

        return this.resume();
    }

    /**
     * @param {Number} globalTime
     */
    evaluate(globalTime) {
        const isReverse = this.direction === 'reverse';

        const itemsToEvaluate = isReverse
            ? [...this.items].reverse()
            : this.items;

        for (const { item, startTime, endTime } of itemsToEvaluate) {
            const hasReachedStart = isReverse
                ? globalTime <= endTime
                : globalTime >= startTime;

            if (hasReachedStart && !item.hasStarted) {
                item.hasStarted = true;

                if (typeof item.onStart === 'function') {
                    item.onStart(item);
                }
            }

            if (!isReverse) {
                if (globalTime < startTime) {
                    continue;
                }

                if (globalTime >= endTime) {
                    if (!item.hasCompleted) {
                        item.evaluate(item.duration);
                        item.hasCompleted = true;
                    }
                } else {
                    item.evaluate(globalTime - startTime);
                }
            } else {
                if (globalTime > endTime) {
                    continue;
                }

                if (globalTime <= startTime) {
                    if (!item.hasCompleted) {
                        item.evaluate(0);
                        item.hasCompleted = true;
                    }
                } else {
                    item.evaluate(globalTime - startTime);
                }
            }
        }
    }

    /**
     * @param {String: 'normal'|'reverse'} [direction]
     * @returns {Sequence}
     */
    reverse(direction) {
        super.reverse(direction);

        this.recalculateDuration();

        for (const { item } of this.items) {
            item.reverse(this.direction);
        }

        if (!this.running) {
            this.timing = this.direction === 'reverse' ? this.duration : 0;
        }

        return this;
    }

    /**
     * @return void
     */
    recalculateDuration() {
        this.duration = this.items.reduce((max, entry) => Math.max(max, entry.endTime), 0);
    }
}