/** テストの小さな道具：test で1件ずつ実行し、最後に done で件数を出す */
let passed = 0;

export function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok  ${name}`);
}

export function done() {
  console.log(`\n${passed} tests passed`);
}
