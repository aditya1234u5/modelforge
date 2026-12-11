#!/usr/bin/env python3
"""
GenCAD to OpenSCAD Converter
Converts GenCAD CAD command sequences to OpenSCAD code
"""

from typing import List, Dict, Any, Optional
from dataclasses import dataclass
from enum import Enum
import json


class CADCommandType(Enum):
    """GenCAD command types (from their vocabulary)"""
    # Primitives
    CUBE = "cube"
    CYLINDER = "cylinder"
    SPHERE = "sphere"
    CONE = "cone"
    
    # Operations
    EXTRUDE = "extrude"
    REVOLVE = "revolve"
    SWEEP = "sweep"
    LOFT = "loft"
    
    # Boolean
    UNION = "union"
    DIFFERENCE = "difference"
    INTERSECTION = "intersection"
    
    # Transform
    TRANSLATE = "translate"
    ROTATE = "rotate"
    SCALE = "scale"
    MIRROR = "mirror"
    
    # Sketch
    SKETCH = "sketch"
    LINE = "line"
    ARC = "arc"
    CIRCLE = "circle"
    RECTANGLE = "rectangle"
    POLYGON = "polygon"
    
    # Parameters
    PARAMETER = "parameter"
    CONSTRAINT = "constraint"


@dataclass
class CADCommand:
    """Represents a single CAD command"""
    type: CADCommandType
    params: Dict[str, Any]
    children: List['CADCommand'] = None
    
    def __post_init__(self):
        if self.children is None:
            self.children = []


class GenCADToOpenSCADConverter:
    """Converts GenCAD command sequences to OpenSCAD"""
    
    def __init__(self):
        self.indent_level = 0
        self.parameters = {}
        self.command_counter = 0
    
    def convert(self, commands: List[Dict]) -> str:
        """Main conversion entry point"""
        self.indent_level = 0
        self.parameters = {}
        self.command_counter = 0
        
        lines = [
            "// Generated from GenCAD",
            "// https://github.com/ferdous-alam/GenCAD",
            "",
            "$fn = 64;  // Default resolution",
            ""
        ]
        
        # Extract parameters first
        self._extract_parameters(commands)
        
        # Add parameter definitions
        if self.parameters:
            lines.append("// Parameters")
            for name, (value, comment) in self.parameters.items():
                lines.append(f"{name} = {value};  // {comment}")
            lines.append("")
        
        # Convert commands
        main_code = self._convert_commands(commands)
        lines.append(main_code)
        
        return "\n".join(lines)
    
    def _extract_parameters(self, commands: List[Dict]):
        """Extract parameters from command sequence"""
        for cmd in commands:
            if cmd.get('type') == 'parameter':
                name = cmd.get('params', {}).get('name', f'param_{self.command_counter}')
                value = cmd.get('params', {}).get('value', 10)
                comment = cmd.get('params', {}).get('description', 'GenCAD parameter')
                self.parameters[name] = (value, comment)
            if 'children' in cmd:
                self._extract_parameters(cmd['children'])
    
    def _convert_commands(self, commands: List[Dict]) -> str:
        """Convert list of commands to OpenSCAD"""
        if not commands:
            return ""
        
        parts = []
        for cmd in commands:
            code = self._convert_command(cmd)
            if code:
                parts.append(code)
        return "\n".join(parts)
    
    def _convert_command(self, cmd: Dict) -> str:
        """Convert single command to OpenSCAD"""
        cmd_type = cmd.get('type', '')
        params = cmd.get('params', {})
        children = cmd.get('children', [])
        
        # Handle different command types
        if cmd_type == 'cube':
            return self._cube(params)
        elif cmd_type == 'cylinder':
            return self._cylinder(params)
        elif cmd_type == 'sphere':
            return self._sphere(params)
        elif cmd_type == 'translate':
            return self._translate(params, children)
        elif cmd_type == 'rotate':
            return self._rotate(params, children)
        elif cmd_type == 'scale':
            return self._scale(params, children)
        elif cmd_type == 'mirror':
            return self._mirror(params, children)
        elif cmd_type == 'union':
            return self._union(children)
        elif cmd_type == 'difference':
            return self._difference(children)
        elif cmd_type == 'intersection':
            return self._intersection(children)
        elif cmd_type == 'extrude':
            return self._extrude(params, children)
        elif cmd_type == 'revolve':
            return self._revolve(params, children)
        elif cmd_type == 'sketch':
            return self._sketch(params, children)
        elif cmd_type == 'parameter':
            return ""  # Already handled in parameters
        else:
            # Unknown command - return as comment
            return f"// Unknown GenCAD command: {cmd_type} {params}"
    
    # Primitive generators
    def _cube(self, params: Dict) -> str:
        size = params.get('size', [10, 10, 10])
        center = params.get('center', True)
        s = f"[{size[0]}, {size[1]}, {size[2]}]" if isinstance(size, list) else str(size)
        return f"cube({s}, center={str(center).lower()});"
    
    def _cylinder(self, params: Dict) -> str:
        h = params.get('height', params.get('h', 10))
        r = params.get('radius', params.get('r', 5))
        r1 = params.get('r1', r)
        r2 = params.get('r2', r)
        center = params.get('center', True)
        
        if r1 == r2:
            return f"cylinder(h={h}, r={r}, center={str(center).lower()});"
        else:
            return f"cylinder(h={h}, r1={r1}, r2={r2}, center={str(center).lower()});"
    
    def _sphere(self, params: Dict) -> str:
        r = params.get('radius', params.get('r', 10))
        return f"sphere(r={r});"
    
    # Transform generators
    def _translate(self, params: Dict, children: List) -> str:
        v = params.get('vector', params.get('v', [0, 0, 0]))
        child_code = self._convert_commands(children)
        if not child_code:
            return ""
        indent = "  " * self.indent_level
        lines = [f"translate([{v[0]}, {v[1]}, {v[2]}]) {{"]
        for line in child_code.split('\n'):
            if line.strip():
                lines.append(f"  {line}")
        lines.append("}")
        return "\n".join(lines)
    
    def _rotate(self, params: Dict, children: List) -> str:
        a = params.get('angle', params.get('a', [0, 0, 0]))
        child_code = self._convert_commands(children)
        if not child_code:
            return ""
        indent = "  " * self.indent_level
        lines = [f"rotate([{a[0]}, {a[1]}, {a[2]}]) {{"]
        for line in child_code.split('\n'):
            if line.strip():
                lines.append(f"  {line}")
        lines.append("}")
        return "\n".join(lines)
    
    def _scale(self, params: Dict, children: List) -> str:
        v = params.get('vector', params.get('v', [1, 1, 1]))
        child_code = self._convert_commands(children)
        if not child_code:
            return ""
        lines = [f"scale([{v[0]}, {v[1]}, {v[2]}]) {{"]
        for line in child_code.split('\n'):
            if line.strip():
                lines.append(f"  {line}")
        lines.append("}")
        return "\n".join(lines)
    
    def _mirror(self, params: Dict, children: List) -> str:
        normal = params.get('normal', [1, 0, 0])
        child_code = self._convert_commands(children)
        if not child_code:
            return ""
        lines = [f"mirror([{normal[0]}, {normal[1]}, {normal[2]}]) {{"]
        for line in child_code.split('\n'):
            if line.strip():
                lines.append(f"  {line}")
        lines.append("}")
        return "\n".join(lines)
    
    # Boolean generators
    def _union(self, children: List) -> str:
        child_code = self._convert_commands(children)
        if not child_code:
            return ""
        return f"union() {{\n{child_code}\n}}"
    
    def _difference(self, children: List) -> str:
        child_code = self._convert_commands(children)
        if not child_code:
            return ""
        return f"difference() {{\n{child_code}\n}}"
    
    def _intersection(self, children: List) -> str:
        child_code = self._convert_commands(children)
        if not child_code:
            return ""
        return f"intersection() {{\n{child_code}\n}}"
    
    # Advanced operations
    def _extrude(self, params: Dict, children: List) -> str:
        height = params.get('height', params.get('h', 10))
        child_code = self._convert_commands(children)
        if not child_code:
            return ""
        return f"linear_extrude(height={height}) {{\n{child_code}\n}}"
    
    def _revolve(self, params: Dict, children: List) -> str:
        angle = params.get('angle', 360)
        child_code = self._convert_commands(children)
        if not child_code:
            return ""
        return f"rotate_extrude(angle={angle}) {{\n{child_code}\n}}"
    
    def _sketch(self, params: Dict, children: List) -> str:
        """Convert 2D sketch to OpenSCAD"""
        # Sketches become 2D shapes for extrusion
        child_code = self._convert_commands(children)
        return child_code


def convert_gencad_to_openscad(gencad_output: Dict) -> str:
    """
    Convert GenCAD API response to OpenSCAD code
    
    Args:
        gencad_output: Response from GenCAD /generate endpoint
        
    Returns:
        OpenSCAD code string
    """
    converter = GenCADToOpenSCADConverter()
    
    # Try to extract commands from various possible formats
    commands = []
    
    if 'cad_programs' in gencad_output:
        for prog in gencad_output['cad_programs']:
            if 'sequence' in prog:
                commands.extend(prog['sequence'])
            elif 'commands' in prog:
                commands.extend(prog['commands'])
    
    if not commands and 'sequence' in gencad_output:
        commands = gencad_output['sequence']
    
    if not commands:
        return "// No GenCAD commands found in response"
    
    return converter.convert(commands)


# Example usage
if __name__ == "__main__":
    # Test with sample GenCAD output
    sample = {
        "cad_programs": [{
            "sequence": [
                {"type": "parameter", "params": {"name": "wing_span", "value": 1200, "description": "Wing span in mm"}},
                {"type": "parameter", "params": {"name": "root_chord", "value": 300, "description": "Root chord in mm"}},
                {"type": "cube", "params": {"size": [100, 50, 10], "center": True}},
                {"type": "translate", "params": {"vector": [0, 0, 20]}, "children": [
                    {"type": "cylinder", "params": {"height": 30, "radius": 5}}
                ]}
            ]
        }]
    }
    
    result = convert_gencad_to_openscad(sample)
    print(result)