const path = require("node:path");
const express = require("express");
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const { z } = require("zod");
const {
  listTodos,
  createTodo,
  updateTodo,
  deleteTodo,
} = require("./todoStore.cjs");
const { buildTodoRouter } = require("./routes/todoRoutes.cjs");

const server = new McpServer({
  name: "todo-server",
  version: "1.0.0",
});

const asTextContent = (message) => [
  {
    type: "text",
    text: message,
  },
];

server.tool(
  "todo_create",
  "Create a new todo item",
  z.object({
    title: z
      .string()
      .min(1, "Title is required")
      .describe("Short description of the todo"),
  }),
  z.object({
    todo: z.object({
      id: z.number(),
      title: z.string(),
      completed: z.boolean(),
    }),
  }),
  async ({ title }) => {
    const todo = createTodo(title);
    return {
      content: asTextContent(`Created todo #${todo.id}: ${todo.title}`),
      structuredContent: { todo },
    };
  }
);

server.tool(
  "todo_list",
  "Return every todo currently in memory",
  z.object({}),
  z.object({
    todos: z.array(
      z.object({
        id: z.number(),
        title: z.string(),
        completed: z.boolean(),
      })
    ),
  }),
  async () => {
    const todos = listTodos();
    return {
      content: asTextContent(`Found ${todos.length} todos.`),
      structuredContent: { todos },
    };
  }
);

server.tool(
  "todo_update",
  "Update the title or completion state of a todo",
  z.object({
    id: z.number().describe("Numeric id returned by todo_list"),
    title: z.string().min(1).optional(),
    completed: z.boolean().optional(),
  }),
  z.object({
    todo: z.object({
      id: z.number(),
      title: z.string(),
      completed: z.boolean(),
    }),
  }),
  async ({ id, title, completed }) => {
    const todo = updateTodo(id, { title, completed });

    return {
      content: asTextContent(`Updated todo #${todo.id}`),
      structuredContent: { todo },
    };
  }
);

server.tool(
  "todo_delete",
  "Delete a todo by id",
  z.object({
    id: z.number(),
  }),
  z.object({
    success: z.literal(true),
  }),
  async ({ id }) => {
    deleteTodo(id);

    return {
      content: asTextContent(`Deleted todo #${id}`),
      structuredContent: { success: true },
    };
  }
);

async function startHttpServer() {
  const app = express();
  const staticDir = path.join(__dirname, "public");

  app.use(express.json());
  app.use(express.static(staticDir));
  app.use("/api/todos", buildTodoRouter());

  const port = Number(process.env.PORT) || 4173;

  return new Promise((resolve) => {
    app.listen(port, () => resolve(port));
  });
}

async function main() {
  const transport = new StdioServerTransport();
  const port = await startHttpServer();
  await server.connect(transport);
  console.error(`Browser UI available at http://localhost:${port}`);
}

main().catch((error) => {
  console.error("Todo MCP server failed:", error);
  process.exit(1);
});
