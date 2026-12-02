/** Shared shapes for .curtbot's static slash-command responses. */

export interface Embed {
	title: string;
	description?: string;
	color: number;
	fields?: { name: string; value: string }[];
}

export interface CommandResponse {
	type: 4;
	data: {
		content?: string;
		embeds?: Embed[];
	};
}

export interface SlashCommand {
	name: string;
	description: string;
	response: CommandResponse;
}
