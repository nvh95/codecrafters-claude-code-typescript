import OpenAI from "openai";
import fs from "fs";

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

  const response = await client.chat.completions.create({
    // model: "anthropic/claude-haiku-4.5",
    // model: "openrouter/free",
    model:
      process.env.LOCAL === "true"
        ? "tngtech/tng-r1t-chimera:free"
        : "anthropic/claude-haiku-4.5",
    // model: "deepseek/deepseek-r1-0528:free",
    messages: [{ role: "user", content: prompt }],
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
    ],
  });
  // console.dir(response, { depth: null });

  if (!response.choices || response.choices.length === 0) {
    throw new Error("no choices in response");
  }

  const message = response.choices?.[0].message;

  const toolCalls = message?.tool_calls;

  const tool = toolCalls?.[0];

  if (tool) {
    const name = tool?.function?.name;
    const args = JSON.parse(tool?.function?.arguments);
    if (name === "Read") {
      const filePath = args.file_path;
      const fileContent = fs.readFileSync(filePath, "utf8");
      console.log(fileContent);
    }
  } else {
    console.log(response.choices[0].message.content);
  }
}

main();
