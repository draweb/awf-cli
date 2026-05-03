import { randomUUID } from "crypto";

export type CliRuntime = {
  json: boolean;
  requestId: string;
};

export function createRuntime(globalJson: boolean): CliRuntime {
  return {
    json: globalJson,
    requestId: randomUUID(),
  };
}
