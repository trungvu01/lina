import { h } from 'vue'
import { ElTag } from 'element-plus'

function renderTags(value, blue = false) {
  const values = Array.isArray(value)
    ? value
    : String(value ?? '').split(',')

  const labels = [...new Set(
    values
      .filter(item => typeof item === 'string')
      .map(item => item.trim())
      .filter(item => item && item !== '-' && item !== '—')
  )]

  if (!labels.length) {
    return h('span', '—')
  }

  const tagStyle = {
    height: 'auto',
    minHeight: '20px',
    lineHeight: '18px',
    whiteSpace: 'normal',
    overflowWrap: 'anywhere'
  }

  if (blue) {
    Object.assign(tagStyle, {
      '--el-tag-bg-color': '#ecf5ff',
      '--el-tag-border-color': '#d9ecff',
      '--el-tag-text-color': '#337ecc'
    })
  }

  return h(
    'span',
    {
      style: {
        display: 'inline-flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '4px',
        maxWidth: '100%',
        padding: '2px 0',
        verticalAlign: 'middle'
      }
    },
    labels.map(label =>
      h(
        ElTag,
        {
          key: label,
          size: 'small',
          type: 'primary',
          effect: 'light',
          disableTransitions: true,
          style: tagStyle
        },
        {
          default: () => label
        }
      )
    )
  )
}

export function formatGreenTags(row, value) {
  return renderTags(value)
}

export function formatBlueTags(row, value) {
  return renderTags(value, true)
}
