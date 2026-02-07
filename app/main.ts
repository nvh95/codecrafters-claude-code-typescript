import OpenAI from "openai";
import fs from "fs";
import type { ChatCompletionCreateParamsBase } from "openai/resources/chat/completions.mjs";
import { execSync, type ExecException } from "child_process";

async function main() {
  const [, , flag, prompt] = process.argv;
  const apiKey = process.env.OPENROUTER_API_KEY;
  const baseURL =
    process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set");
  }
  if (flag !== "-p" || !prompt) {
    throw new Error("error: -p flag is required");
  }

  const client = new OpenAI({
    apiKey: apiKey,
    baseURL: baseURL,
  });

  let messages = [
    { role: "user", content: prompt },
  ] as ChatCompletionCreateParamsBase["messages"];

  while (true) {
    const response = await client.chat.completions.create({
      // model: "anthropic/claude-haiku-4.5",
      // model: "openrouter/free",
      model:
        process.env.LOCAL === "true"
          ? "tngtech/tng-r1t-chimera:free"
          : "anthropic/claude-haiku-4.5",
      // model: "deepseek/deepseek-r1-0528:free",
      messages,
      // max_tokens: 8000,
      tools: [
        {
          type: "function",
          function: {
            name: "Read",
            description: "Read and return the contents of a file",
            parameters: {
              type: "object",
              properties: {
                file_path: {
                  type: "string",
                  description: "The path to the file to read",
                },
              },
              required: ["file_path"],
            },
          },
        },
        {
          type: "function",
          function: {
            name: "Write",
            description: "Write content to a file",
            parameters: {
              type: "object",
              required: ["file_path", "content"],
              properties: {
                file_path: {
                  type: "string",
                  description: "The path of the file to write to",
                },
                content: {
                  type: "string",
                  description: "The content to write to the file",
                },
              },
            },
          },
        },
        {
          type: "function",
          function: {
            name: "Bash",
            description: "Execute a shell command",
            parameters: {
              type: "object",
              required: ["command"],
              properties: {
                command: {
                  type: "string",
                  description: "The command to execute",
                },
              },
            },
          },
        },
      ],
    });
    // console.dir(response, { depth: null });

    if (!response.choices || response.choices.length === 0) {
      throw new Error("no choices in response");
    }

    const message = response.choices?.[0].message;

    const toolCalls = message?.tool_calls || [];
    if (
      toolCalls.length === 0 ||
      response.choices?.[0].finish_reason === "stop"
    ) {
      console.log(response.choices[0].message.content);
      break;
    }
    messages.push(message);

    toolCalls.forEach((tool) => {
      const name = tool.function?.name;
      const args = JSON.parse(tool.function?.arguments);
      if (name === "Read") {
        const filePath = args.file_path;
        const fileContent = fs.readFileSync(filePath, "utf8");
        messages.push({
          role: "tool",
          tool_call_id: tool.id,
          content: fileContent,
        });
      }
      if (name === "Write") {
        const filePath = args.file_path;
        const fileContent = args.content;
        fs.writeFileSync(filePath, fileContent);
        messages.push({
          role: "tool",
          tool_call_id: tool.id,
          content: `File written to ${filePath}`,
        });
      }
      if (name === "Bash") {
        const command = args.command;
        let output = "";
        try {
          output = execSync(command, { encoding: "utf8" });
        } catch (error) {
          if (error instanceof Error) {
            output =
              (error as ExecException)?.stderr?.toString() ?? error.message;
          } else {
            output = String(error);
          }
        }
        messages.push({
          role: "tool",
          tool_call_id: tool.id,
          content: output,
        });
      }
    });
  }
}

main();
