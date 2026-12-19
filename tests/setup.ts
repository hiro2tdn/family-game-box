/**
 * どのテストファイルにも入る準備。
 * テストの前に一度、ほかの仕事（テストの実行役どうしのやりとり）に順番をゆずる。重いテストが同期で続くと、
 * やりとりの返事を受け取れないまま 60 秒たち、「Timeout calling "onTaskUpdate"」で失敗になるため
 * （games.test.ts は CI で 60 秒をこえることがある）
 */
import { beforeEach } from "vitest";

beforeEach(() => new Promise<void>((done) => setImmediate(done)));
