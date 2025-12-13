const path = require("node:path");
const { randomUUID } = require("node:crypto");
const express = require("express");
const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { StreamableHTTPServerTransport } = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
const { isInitializeRequest } = require("@modelcontextprotocol/sdk/types.js");
const { z } = require("zod");

class InMemoryEventStore {
  constructor() {
    this.events = new Map();
  }

  generateEventId(streamId) {
    return `${streamId}_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
  }

  getStreamIdFromEventId(eventId) {
    const parts = eventId.split("_");
    return parts.length > 0 ? parts[0] : "";
  }

  async storeEvent(streamId, message) {
    const eventId = this.generateEventId(streamId);
    if (!this.events.has(streamId)) {
      this.events.set(streamId, []);
    }
    this.events.get(streamId).push({ eventId, message });
    return eventId;
  }

  async getEventsSince(streamId, lastEventId) {
    const streamEvents = this.events.get(streamId) || [];
    if (!lastEventId) {
      return streamEvents;
    }
    const lastIndex = streamEvents.findIndex((e) => e.eventId === lastEventId);
    return lastIndex >= 0 ? streamEvents.slice(lastIndex + 1) : streamEvents;
  }
}
const {
  listTodos,
  createTodo,
  updateTodo,
  deleteTodo,
} = require("./todoStore.cjs");
const { buildTodoRouter } = require("./routes/todoRoutes.cjs");

function createServer() {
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

  return server;
}

const transports = {};

async function startHttpServer() {
  const app = express();
  const staticDir = path.join(__dirname, "public");

  app.use(express.json());
  app.use(express.static(staticDir));
  app.use("/api/todos", buildTodoRouter());

  app.post("/mcp", async (req, res) => {
    const sessionId = req.headers["mcp-session-id"];

    try {
      let transport;
      if (sessionId && transports[sessionId]) {
        transport = transports[sessionId];
      } else if (!sessionId && isInitializeRequest(req.body)) {
        const eventStore = new InMemoryEventStore();
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          eventStore, 
          onsessioninitialized: (sid) => {
            transports[sid] = transport;
          },
        });

        transport.onclose = () => {
          const sid = transport.sessionId;
          if (sid && transports[sid]) {
            delete transports[sid];
          }
        };

        const server = createServer();
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
        return; 
      } else {
        res.status(400).json({
          jsonrpc: "2.0",
          error: {
            code: -32000,
            message: "Bad Request: No valid session ID provided",
          },
          id: null,
        });
        return;
      }

      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error("Error handling MCP request:", error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: "Internal server error",
          },
          id: null,
        });
      }
    }
  });

  app.get("/mcp", async (req, res) => {
    const sessionId = req.headers["mcp-session-id"];
    if (!sessionId || !transports[sessionId]) {
      res.status(400).send("Invalid or missing session ID");
      return;
    }

    const lastEventId = req.headers["last-event-id"];
    if (lastEventId) {
      console.log(`Client reconnecting with Last-Event-ID: ${lastEventId}`);
    } else {
      console.log(`Establishing new SSE stream for session ${sessionId}`);
    }

    const transport = transports[sessionId];
    await transport.handleRequest(req, res);
  });

  app.delete("/mcp", async (req, res) => {
    const sessionId = req.headers["mcp-session-id"];
    if (!sessionId || !transports[sessionId]) {
      res.status(400).send("Invalid or missing session ID");
      return;
    }

    try {
      const transport = transports[sessionId];
      await transport.handleRequest(req, res);
    } catch (error) {
      console.error("Error handling session termination:", error);
      if (!res.headersSent) {
        res.status(500).send("Error processing session termination");
      }
    }
  });

  const port = Number(process.env.PORT) || 4173;

  return new Promise((resolve) => {
    app.listen(port, () => {
      console.log(`MCP Todo Server listening on port ${port}`);
      resolve(port);
    });
  });
}

process.on("SIGINT", async () => {
  for (const sessionId in transports) {
    try {
      await transports[sessionId].close();
      delete transports[sessionId];
    } catch (error) {
      console.error(`Error closing transport for session ${sessionId}:`, error);
    }
  }
  process.exit(0);
});

async function main() {
  await startHttpServer();
}

main().catch((error) => {
  console.error("Todo MCP server failed:", error);
  process.exit(1);
});
