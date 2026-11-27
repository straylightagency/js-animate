import Playable from "./Playable.js";
import {getEasingFunction} from "./easing.js";

/**
 * Standalone Animation class
 *
 * @author anthony@straylightagency.be
 */
export default class Animation extends Playable {
    /**
     * @type {Number}
     */
    fromMs = 0;

    /**
     * @type {Number}
     */
    toMs = 0;

    /**
     * @param {Number} t
     * @param {Number} b
     * @param {Number} c
     * @param {Number} d
     * @returns {Number}
     */
    easing = (t, b, c, d) => 0;

    /**
     * @param {number|{}} v
     * @param {Number} t
     */
    update = (v, t) => {};

    /**
     * @param {Object} config
     * @param {number|{}} config.from
     * @param {number|{}} config.to
     * @param {Number} config.duration
     * @param {String|Function} config.easing
     * @param {Function} config.update
     * @param {Boolean} config.autoplay
     */
    constructor(config) {
        super(config);

        const { from, to, duration, easing, update, autoplay = true } = config;

        if (typeof duration !== "number") throw new Error("Argument `duration` must be a Number.");
        if (typeof update !== "function") throw new Error("Argument `update` is required and must be a function.");
        if (typeof from !== typeof to) throw new Error("Arguments `from` and `to` must be of the same type.");

        this.fromMs = from;
        this.toMs = to;
        this.easing = getEasingFunction(easing);
        this.update = update;

        if (autoplay) {
            this.start().then(r => {});
        }
    }

    /**
     *
     * @param localTime
     * @returns {void|Function}
     */
    evaluate(localTime) {
        const clampedTime = Math.max(0, Math.min(localTime, this.duration));

        if (typeof this.fromMs === "object") {
            const values = Object.fromEntries(
                Object.entries(this.fromMs).map(([key, startVal]) => {
                    const endVal = this.toMs[key] ?? 0;
                    const val = this.easing(clampedTime, startVal, endVal - startVal, this.duration);
                    return [key, val];
                })
            );
            return this.update(values, clampedTime);
        } else {
            const val = this.easing(clampedTime, this.fromMs, this.toMs - this.fromMs, this.duration);
            return this.update(val, clampedTime);
        }
    }
}