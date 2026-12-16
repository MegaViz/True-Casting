import "@testing-library/jest-dom/jest-globals";
import { TextDecoder, TextEncoder } from "node:util";
import { afterEach } from "@jest/globals";
import { cleanup } from "@testing-library/react";

// jsdom omits these browser globals; Node's implementations match the spec.
Object.assign(globalThis, { TextEncoder, TextDecoder });

afterEach(cleanup);
