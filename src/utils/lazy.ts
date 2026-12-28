export class Lazy<T> {
  #state: [false, () => T] | [true, T];

  constructor(fn: () => T) {
    this.#state = [false, fn];
  }

  get value() {
    if (this.#state[0]) {
      return this.#state[1];
    } else {
      const value = this.#state[1]();
      this.#state = [true, value];

      return value;
    }
  }
}
