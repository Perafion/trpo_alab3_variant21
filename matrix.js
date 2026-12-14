export function boundarySum(matrix) {
  if (!Array.isArray(matrix) || matrix.length === 0 || matrix.length > 100) {
    throw new Error('Matrix must have from 1 to 100 rows');
  }
  const n = matrix.length;
  if (!matrix.every(row => Array.isArray(row) && row.length === n &&
      row.every(value => typeof value === 'number' && Number.isFinite(value)))) {
    throw new Error('Matrix must be square and contain finite numbers');
  }
  if (n === 1) return matrix[0][0];

  let sum = 0;
  for (let j = 0; j < n; j++) {
    sum += matrix[0][j] + matrix[n - 1][j];
  }
  for (let i = 1; i < n - 1; i++) {
    sum += matrix[i][0] + matrix[i][n - 1];
  }
  if (!Number.isFinite(sum)) throw new Error('Sum is out of range');
  return sum;
}
