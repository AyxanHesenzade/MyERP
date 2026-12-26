import { Form } from 'antd';
import { Choice } from '../../../core/ui/fields';
import { accountOptions, useAccounts } from '../hooks';

export function AccountField({ name = 'accountId', label = 'Hesab', currency, extra = [] }: {
  name?: string; label?: string; currency?: string; extra?: { label: string; value: string }[];
}) {
  const { data = [] } = useAccounts();
  const list = currency ? data.filter((a) => a.currency === currency) : data;
  return (
    <Form.Item name={name} label={label} rules={[{ required: true, message: currency ? `${currency} hesabı seç` : 'Hesab seç' }]}>
      <Choice options={[...accountOptions(list), ...extra]} />
    </Form.Item>
  );
}
