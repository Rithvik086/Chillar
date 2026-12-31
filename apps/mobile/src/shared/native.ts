import { requireOptionalNativeModule } from "expo";

/** Whether this build of the app contains a native module. An older build lacks those added since. */
export function hasNativeModule(name: string): boolean {
  return requireOptionalNativeModule(name) !== null;
}
