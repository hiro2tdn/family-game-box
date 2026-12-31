/**
 * どのテストファイルにも入る準備。
 * テストの前に一度、ほかの仕事（テストの実行役どうしのやりとり）に順番をゆずる。重いテストが同期で続くと、
 * やりとりの返事を受け取れないまま 60 秒たち、「Timeout calling "onTaskUpdate"」で失敗になるため
 * （all-games.ts は CI で時間がかかる）
 */
import { beforeEach } from "vitest";

beforeEach(() => new Promise<void>((done) => setImmediate(done)));
