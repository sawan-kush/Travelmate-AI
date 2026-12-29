const tests = [
  {
    title: 'First adapter',
    size: 'Small test: 15 examples',
    columns: ['Measure', 'Base', 'Fine-tuned'],
    rows: [['ROUGE-L', '0.123', '0.62'], ['Clean answers', '0/15', '11/15']],
  },
  {
    title: 'Retrained adapter with RAG',
    size: 'Small test: 5 policy questions',
    columns: ['Measure', 'Base with RAG', 'Retrained with RAG'],
    rows: [['Correct answers', '1/5', '4/5']],
  },
]

export function Evaluation() {
  return (
    <div className="wrap max-w-3xl py-12">
      <h1>Evaluation</h1>
      <p className="mt-4 text-muted">These are two small tests. They give an early signal and do not show how the assistant performs in general.</p>
      {tests.map((test) => (
        <section key={test.title} className="mt-10">
          <h2>{test.title}</h2>
          <p className="mt-1 font-bold text-muted">{test.size}</p>
          <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full text-left tabular-nums">
              <caption className="sr-only">{test.title}, {test.size}</caption>
              <thead>
                <tr>{test.columns.map((column) => <th key={column} scope="col" className="p-3">{column}</th>)}</tr>
              </thead>
              <tbody>
                {test.rows.map(([name, base, tuned]) => (
                  <tr key={name} className="border-t border-line">
                    <th scope="row" className="p-3 font-normal">{name}</th>
                    <td className="p-3">{base}</td>
                    <td className="p-3 font-bold">{tuned}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  )
}
