
async function main() {
  const response = await fetch("http://localhost:11434/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "qwen2.5:3b",
      messages: [
        {
          role: "user",
          content: "Explain what RAG means in AI in simple terms."
        }
      ],
      stream: false
    })
  });

  const data = await response.json();

  console.log("\nAI Response:\n");
  console.log(data.message.content);
}


main();
